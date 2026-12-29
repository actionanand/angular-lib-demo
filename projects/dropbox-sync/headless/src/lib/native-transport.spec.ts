import { beforeEach, expect, it, vi } from 'vitest';

import { NativeDropboxSession } from './native-transport';

const bridge = {
  bridgePrivacy: vi.fn(),
  restorePolicy: vi.fn(),
  password: vi.fn(),
  beginSnapshot: vi.fn(),
};
const transport = bridge as unknown as NonNullable<ConstructorParameters<typeof NativeDropboxSession>[1]>;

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
  const native = new NativeDropboxSession(config, transport);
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

it('requires the actual registered native policy in strict mode', async () => {
  const native = new NativeDropboxSession({ ...config, requireEncryptedRestore: true }, transport);
  bridge.restorePolicy.mockResolvedValueOnce({ requireEncryptedRestore: false })
    .mockResolvedValueOnce({ requireEncryptedRestore: true });
  await expect(native.verifyRestorePolicy()).rejects.toMatchObject({ code: 'configuration' });
  await expect(native.verifyRestorePolicy()).resolves.toBeUndefined();
  expect(bridge.restorePolicy).toHaveBeenCalledWith({
    namespace: 'fixture', configuration: expect.objectContaining({ requireEncryptedRestore: true }),
  });
  await new NativeDropboxSession(config, transport).verifyRestorePolicy();
  expect(bridge.restorePolicy).toHaveBeenCalledTimes(2);
});
