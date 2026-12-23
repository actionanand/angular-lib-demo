import { BackupEntry, DropboxAccount, DropboxSyncConfig, DropboxSyncError, DropboxTransport } from './contracts';

const api = 'https://api.dropboxapi.com/2/';
const content = 'https://content.dropboxapi.com/2/';
const tokenUrl = 'https://api.dropboxapi.com/oauth2/token';

function object(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new DropboxSyncError('provider');
  return value as Record<string, unknown>;
}

function string(value: unknown): string {
  if (typeof value !== 'string' || !value) throw new DropboxSyncError('provider');
  return value;
}

function file(value: unknown): BackupEntry {
  const entry = object(value);
  const size = entry['size'];
  if (typeof size !== 'number' || !Number.isSafeInteger(size) || size < 0) throw new DropboxSyncError('provider');
  const contentHash = string(entry['content_hash']);
  const modifiedAt = string(entry['server_modified']);
  if (!/^[a-f0-9]{64}$/.test(contentHash) || !Number.isFinite(Date.parse(modifiedAt))) {
    throw new DropboxSyncError('provider');
  }
  return {
    id: string(entry['id']), revision: string(entry['rev']), path: string(entry['path_lower']),
    size, contentHash, modifiedAt,
  };
}

function urlSafe(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export class BrowserDropboxTransport implements DropboxTransport {
  private token?: { value: string; expires: number };
  private readonly sessionKey: string;
  private readonly redirect: URL;

  constructor(private readonly config: DropboxSyncConfig, private readonly browser: Window) {
    this.redirect = new URL(config.redirectUri ?? browser.location.pathname, browser.location.href);
    if (!browser.isSecureContext || !config.appKey || this.redirect.origin !== browser.location.origin
      || this.redirect.username || this.redirect.password || this.redirect.search || this.redirect.hash) {
      throw new DropboxSyncError('configuration');
    }
    this.sessionKey = 'ng-ar-ds-oauth:' + config.appKey + ':' + config.namespace;
  }

  async connect(signal: AbortSignal): Promise<void> {
    const verifier = urlSafe(crypto.getRandomValues(new Uint8Array(32)));
    const state = urlSafe(crypto.getRandomValues(new Uint8Array(32)));
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    signal.throwIfAborted();
    this.browser.sessionStorage.setItem(this.sessionKey, JSON.stringify({ verifier, state, started: Date.now() }));
    const url = new URL('https://www.dropbox.com/oauth2/authorize');
    url.search = new URLSearchParams({
      client_id: this.config.appKey ?? '', response_type: 'code', redirect_uri: this.redirect.href,
      state, code_challenge: urlSafe(new Uint8Array(digest)), code_challenge_method: 'S256',
      token_access_type: 'online', scope: 'account_info.read files.metadata.read files.content.read files.content.write',
    }).toString();
    this.browser.location.assign(url.href);
  }

  async account(signal: AbortSignal): Promise<DropboxAccount | null> {
    await this.finishAuthorization(signal);
    if (!this.token || this.token.expires <= Date.now()) return null;
    const current = object(await (await this.rpc('users/get_current_account', null, signal)).json());
    return { id: string(current['account_id']), name: string(object(current['name'])['display_name']) };
  }

  private async finishAuthorization(signal: AbortSignal): Promise<void> {
    const url = new URL(this.browser.location.href);
    if (url.pathname !== this.redirect.pathname || (!url.searchParams.has('code') && !url.searchParams.has('error'))) return;
    const pending = this.browser.sessionStorage.getItem(this.sessionKey);
    if (!pending) return;
    const transaction = object(JSON.parse(pending));
    const { state, started, verifier } = transaction;
    if (typeof state !== 'string' || url.searchParams.getAll('state').length !== 1 ||
        state !== url.searchParams.get('state')) throw new DropboxSyncError('authorization');
    this.browser.sessionStorage.removeItem(this.sessionKey);
    const code = url.searchParams.get('code');
    const error = url.searchParams.get('error');
    const codeCount = url.searchParams.getAll('code').length;
    for (const key of ['code', 'state', 'error', 'error_description']) url.searchParams.delete(key);
    this.browser.history.replaceState(this.browser.history.state, '', url.href);
    if (error === 'access_denied') throw new DropboxSyncError('authorization-cancelled');
    if (!code || codeCount !== 1 || error || typeof verifier !== 'string' ||
        typeof started !== 'number' || started > Date.now() || Date.now() - started > 600_000) {
      throw new DropboxSyncError('authorization');
    }
    const response = await this.request(tokenUrl, {
      body: new URLSearchParams({
        grant_type: 'authorization_code', code, code_verifier: verifier,
        client_id: this.config.appKey ?? '', redirect_uri: this.redirect.href,
      }),
    }, signal);
    if (!response.ok) throw new DropboxSyncError('authorization');
    const result = object(await response.json());
    signal.throwIfAborted();
    const lifetime = result['expires_in'];
    if (typeof lifetime !== 'number' || !Number.isFinite(lifetime) || lifetime <= 0) {
      throw new DropboxSyncError('authorization');
    }
    this.token = { value: string(result['access_token']), expires: Date.now() + lifetime * 1000 };
  }

  async disconnect(signal: AbortSignal): Promise<void> {
    try {
      if (this.token && this.token.expires > Date.now()) await this.rpc('auth/token/revoke', null, signal);
    } finally {
      this.clearLocalAuthorization();
    }
  }

  clearLocalAuthorization(): void {
    this.token = undefined;
    this.browser.sessionStorage.removeItem(this.sessionKey);
  }

  async list(directory: string, signal: AbortSignal): Promise<readonly BackupEntry[]> {
    let response = await this.rpcResponse('files/list_folder', { path: directory, recursive: false }, signal);
    if (response.status === 409) {
      const error = object(object(await response.json())['error']);
      if (error['.tag'] === 'path' && object(error['path'])['.tag'] === 'not_found') return [];
      throw new DropboxSyncError('provider');
    }
    const result: BackupEntry[] = [];
    const cursors = new Set<string>();
    do {
      this.requireSuccess(response);
      const page = object(await response.json());
      if (!Array.isArray(page['entries']) || typeof page['has_more'] !== 'boolean') throw new DropboxSyncError('provider');
      for (const entry of page['entries']) {
        if (object(entry)['.tag'] === 'file') result.push(file(entry));
      }
      if (!page['has_more']) return result;
      const cursor = string(page['cursor']);
      if (cursors.has(cursor) || cursors.size >= 1000) throw new DropboxSyncError('provider');
      cursors.add(cursor);
      response = await this.rpc('files/list_folder/continue', { cursor }, signal);
    } while (true);
  }

  async create(path: string, bytes: Blob, signal: AbortSignal): Promise<BackupEntry> {
    const headers = this.authorizedHeaders();
    headers.set('Content-Type', 'application/octet-stream');
    headers.set('Dropbox-API-Arg', JSON.stringify({ path, mode: 'add', autorename: false, strict_conflict: true }));
    const response = await this.request(content + 'files/upload', { headers, body: bytes }, signal);
    this.requireSuccess(response);
    return file(await response.json());
  }

  async download(entry: BackupEntry, maximumBytes: number, signal: AbortSignal): Promise<Blob> {
    if (entry.size > maximumBytes) throw new DropboxSyncError('too-large');
    const headers = this.authorizedHeaders();
    headers.set('Dropbox-API-Arg', JSON.stringify({ path: 'rev:' + entry.revision }));
    const response = await this.request(content + 'files/download', { headers }, signal);
    this.requireSuccess(response);
    const receipt = file(JSON.parse(response.headers.get('Dropbox-API-Result') ?? 'null'));
    if (receipt.id !== entry.id || receipt.revision !== entry.revision || receipt.size !== entry.size
      || receipt.contentHash !== entry.contentHash || !response.body) {
      await response.body?.cancel();
      throw new DropboxSyncError('invalid-backup');
    }
    const reader = response.body.getReader();
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let count = 0;
    try {
      for (;;) {
        signal.throwIfAborted();
        const chunk = await reader.read();
        if (chunk.done) break;
        count += chunk.value.byteLength;
        if (count > maximumBytes || count > entry.size) throw new DropboxSyncError('too-large');
        chunks.push(new Uint8Array(chunk.value));
      }
      if (count !== entry.size) throw new DropboxSyncError('invalid-backup');
      return new Blob(chunks);
    } finally {
      await reader.cancel();
      reader.releaseLock();
    }
  }

  private authorizedHeaders(): Headers {
    if (!this.token || this.token.expires <= Date.now()) throw new DropboxSyncError('disconnected');
    return new Headers({ Authorization: 'Bearer ' + this.token.value });
  }

  private rpcResponse(endpoint: string, body: unknown, signal: AbortSignal): Promise<Response> {
    const headers = this.authorizedHeaders();
    headers.set('Content-Type', 'application/json');
    return this.request(api + endpoint, { headers, body: JSON.stringify(body) }, signal);
  }

  private async rpc(endpoint: string, body: unknown, signal: AbortSignal): Promise<Response> {
    const response = await this.rpcResponse(endpoint, body, signal);
    this.requireSuccess(response);
    return response;
  }

  private requireSuccess(response: Response): void {
    if (response.ok) return;
    if (response.status === 401) {
      this.token = undefined;
      throw new DropboxSyncError('disconnected');
    }
    if (response.status === 403) throw new DropboxSyncError('permission');
    throw new DropboxSyncError(response.status === 409 ? 'conflict' : 'provider');
  }

  private async request(url: string, init: RequestInit, signal: AbortSignal): Promise<Response> {
    try {
      return await this.browser.fetch(url, { ...init, method: 'POST', credentials: 'omit',
        redirect: 'error', cache: 'no-store', signal });
    } catch {
      throw new DropboxSyncError(signal.aborted ? 'cancelled' : 'network');
    }
  }
}
