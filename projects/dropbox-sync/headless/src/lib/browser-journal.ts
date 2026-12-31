import { DropboxSyncConfig, DropboxSyncError } from './contracts';

interface Receipt {
  readonly path: string;
  readonly size: number;
  readonly contentHash: string;
}

export interface UploadJournal {
  readonly listing: string;
  readonly receipt: Receipt;
  readonly pending: boolean;
}

/** Stores remote metadata only. The caller must verify any receipt read from storage. */
export class BrowserJournal {
  constructor(private readonly browser: Window, private readonly key: string, private readonly memory?: Map<string, string>) {}

  static async open(browser: Window, config: DropboxSyncConfig, accountId: string,
    memory?: Map<string, string>): Promise<BrowserJournal> {
    const scope = JSON.stringify([accountId, config.appKey, config.namespace, config.directory.toLowerCase(),
      config.prefix.toLowerCase(), (config.extension ?? 'ards').toLowerCase()]);
    const digest = new Uint8Array(await browser.crypto.subtle.digest('SHA-256', new TextEncoder().encode(scope)));
    const key = 'ng-ar-ds-journal:v1:' + Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
    return new BrowserJournal(browser, key, memory);
  }

  async lock<T>(signal: AbortSignal, action: () => Promise<T>): Promise<T> {
    if (!this.browser.navigator.locks) throw new DropboxSyncError('unsupported-platform');
    return this.browser.navigator.locks.request(this.key, { signal }, action);
  }

  read(): UploadJournal | undefined {
    return this.inspect().entry;
  }

  /** An unreadable record may still contain evidence of a submitted upload. */
  inspect(): { entry?: UploadJournal; unreadable: boolean } {
    try {
      const raw = this.memory ? this.memory.get(this.key) : this.browser.localStorage.getItem(this.key);
      if (raw === undefined || raw === null) return { unreadable: false };
      const entry = JSON.parse(raw) as Partial<UploadJournal> | null;
      const receipt = entry?.receipt;
      if (entry && typeof entry.pending === 'boolean' && typeof entry.listing === 'string'
          && receipt && typeof receipt.path === 'string' && Number.isSafeInteger(receipt.size)
          && receipt.size > 0 && typeof receipt.contentHash === 'string' && /^[a-f0-9]{64}$/.test(receipt.contentHash)) {
        return { entry: { pending: entry.pending, listing: entry.listing, receipt }, unreadable: false };
      }
      return { unreadable: true };
    } catch {
      return { unreadable: true };
    }
  }

  save(entry: UploadJournal): void {
    try {
      if (this.memory) this.memory.set(this.key, JSON.stringify(entry));
      else this.browser.localStorage.setItem(this.key, JSON.stringify(entry));
    } catch {
      throw new DropboxSyncError('configuration');
    }
  }

  clear(): void {
    try {
      if (this.memory) this.memory.delete(this.key);
      else this.browser.localStorage.removeItem(this.key);
    } catch {
      throw new DropboxSyncError('configuration');
    }
  }
}
