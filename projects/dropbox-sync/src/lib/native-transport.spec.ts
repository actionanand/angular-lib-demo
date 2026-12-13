import { beforeEach, expect, it, vi } from 'vitest';

const bridge = vi.hoisted(() => ({
  bridgePrivacy: vi.fn(),
  password: vi.fn(),
  beginSnapshot: vi.fn(),
}));
vi.mock('@capacitor/core', () => ({ registerPlugin: () => bridge }));

import { NativeDropboxSession } from './native-transport';

beforeEach(() => {
  vi.clearAllMocks();
  bridge.bridgePrivacy.mockResolvedValue({ private: false });
});

it('fails closed before sending passwords or snapshot data to a logging bridge', async () => {
  const native = new NativeDropboxSession('fixture');
  await expect(native.password('unlock', 'fixture phrase')).rejects.toMatchObject({ code: 'configuration' });
  await expect(native.prepare({ revision: '1', fingerprint: 'example', bytes: new Blob(['sample']) },
    'fixture-v1', new AbortController().signal)).rejects.toMatchObject({ code: 'configuration' });
  expect(bridge.password).not.toHaveBeenCalled();
  expect(bridge.beginSnapshot).not.toHaveBeenCalled();
});
