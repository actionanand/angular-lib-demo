import { beforeEach, expect, it, vi } from 'vitest';

const bridge = vi.hoisted(() => ({
  bridgePrivacy: vi.fn(),
  password: vi.fn(),
  beginSnapshot: vi.fn(),
}));
vi.mock('@capacitor/core', () => ({ registerPlugin: () => bridge }));

import { NativeDropboxSession } from './native-transport';
const config = {
  appName: 'Fixture', namespace: 'fixture', directory: '/fixture', prefix: 'Fixture',
  adapter: {
    async snapshot() { throw new Error('unused'); },
    async preview() { throw new Error('unused'); },
    async applyRestore() { throw new Error('unused'); },
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  bridge.bridgePrivacy.mockResolvedValue({ private: false });
});

it('fails closed before sending passwords or snapshot data to a logging bridge', async () => {
  const native = new NativeDropboxSession(config);
  const signal = new AbortController().signal;
  const submitted = vi.fn();
  await expect(native.password('session', signal, submitted, 'unlock', 'fixture phrase'))
    .rejects.toMatchObject({ code: 'configuration' });
  await expect(native.prepare({ revision: '1', fingerprint: 'example', bytes: new Blob(['sample']) },
    'fixture-v1', signal, submitted)).rejects.toMatchObject({ code: 'configuration' });
  expect(bridge.password).not.toHaveBeenCalled();
  expect(bridge.beginSnapshot).not.toHaveBeenCalled();
  expect(submitted).not.toHaveBeenCalled();
});
