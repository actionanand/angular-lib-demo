import { afterEach, it, expect, vi } from 'vitest';
import { BrowserDropboxTransport } from './browser-transport';
import { DropboxDataAdapter } from './contracts';

const session = 'ng-ar-ds-oauth:public-app-key:oauth-fixture';
const original = location.href;
const adapter: DropboxDataAdapter = {
  async snapshot() { throw new Error('Not used'); },
  async preview() { throw new Error('Not used'); },
  async applyRestore() { throw new Error('Not used'); },
};

function transport(returnState: string) {
  sessionStorage.setItem(session, JSON.stringify({ verifier: 'verifier', state: 'expected', started: Date.now() }));
  history.replaceState(history.state, '', '/dropbox-fixture?code=sample&state=' + returnState);
  return new BrowserDropboxTransport({
    appName: 'OAuth test', appKey: 'public-app-key', namespace: 'oauth-fixture',
    directory: '/test', prefix: 'test', redirectUri: location.origin + '/dropbox-fixture', adapter,
  }, window);
}

const response = (data: unknown) => new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } });

afterEach(() => {
  vi.restoreAllMocks();
  sessionStorage.removeItem(session);
  history.replaceState(history.state, '', original);
});

it('rejects mismatched OAuth state before sending a token request', async () => {
  const fetch = vi.spyOn(window, 'fetch').mockRejectedValue(new Error('unexpected request'));
  await expect(transport('wrong').account(new AbortController().signal)).rejects.toMatchObject({ code: 'authorization' });
  expect(fetch).not.toHaveBeenCalled();
});

it('consumes the verifier once, pins the token request and detects a repeating list cursor', async () => {
  const client = transport('expected');
  const page = { entries: [], has_more: true, cursor: 'cursor' };
  const fetch = vi.spyOn(window, 'fetch')
    .mockResolvedValueOnce(response({ access_token: 'fixture-token', expires_in: 60 }))
    .mockResolvedValueOnce(response({ account_id: 'fixture-id', name: { display_name: 'Fixture' } }))
    .mockResolvedValueOnce(response(page))
    .mockResolvedValueOnce(response(page));
  const signal = new AbortController().signal;
  await expect(client.account(signal)).resolves.toEqual({ id: 'fixture-id', name: 'Fixture' });
  expect(sessionStorage.getItem(session)).toBeNull();
  expect(location.search).toBe('');
  const [url, init] = fetch.mock.calls[0];
  expect(url).toBe('https://api.dropboxapi.com/oauth2/token');
  expect(new URLSearchParams(String(init?.body)).get('code_verifier')).toBe('verifier');
  expect(init?.redirect).toBe('error');
  await expect(client.list('/test', signal)).rejects.toMatchObject({ code: 'provider' });
  expect(fetch.mock.calls.length).toBe(4);
});
