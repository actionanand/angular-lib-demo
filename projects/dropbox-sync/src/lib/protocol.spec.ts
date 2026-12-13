import { DropboxSyncError } from './contracts';
import { dropboxContentHash, openBackup, sealBackup } from './protocol';

const fromHex = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], byte => Number.parseInt(byte, 16));
const text = new TextDecoder();

describe('portable Dropbox backups', () => {
  it('matches the upstream JVM Unicode v1 fixture', async () => {
    const encrypted = fromHex('415244530d0a1a0a01000927c0000102030405060708090a0b0c0d0e0f101112131415161718191a1be505636538de88d64d63b53987d6e066e3b3fb289e709edd18997b848dd15dcbe6e9584e5a94b8cc5145647ff6d377521faeaa7e');
    const password = text.decode(fromHex('4578616d706c657ce0aea4e0aeaee0aebfe0aeb4e0af8d7ce0a4b8e0a482e0a4b8e0a58de0a495e0a583e0a4a4e0a4aee0a58d7ce6bca27cf09f9492'));
    expect(await (await openBackup(new Blob([encrypted]), 4096, password)).text())
      .toBe('ARDS synthetic compatibility fixture');
  });

  it('authenticates the independent v2 terminal record', async () => {
    const encrypted = fromHex('415244530d0a1a0a02000927c0000102030405060708090a0b0c0d0e0f101112131415161700000000000000153cf3d2e117c32330c6d902264b77dfcfd5995e0882bad74b64a7930187144a965d5a0c3d427ecae9c438f8e399f03283ba9352b735');
    const password = 'Sól-सुरक्षित-🔒-backup';
    expect(await (await openBackup(new Blob([encrypted]), 4096, password)).text()).toBe('AR Dropbox Sync 🔒\n');
    encrypted[encrypted.length - 1] ^= 1;
    await expect(openBackup(new Blob([encrypted]), 4096, password)).rejects.toMatchObject({ code: 'wrong-password' });
  });

  it('round trips browser writes and rejects incorrect passwords, formats and size limits', async () => {
    const password = 'My local test phrase';
    const encrypted = await sealBackup(new Blob(['snapshot']), password, 4096);
    expect(await (await openBackup(encrypted, 4096, password)).text()).toBe('snapshot');
    await expect(openBackup(encrypted, 4096, 'wrong')).rejects.toMatchObject({ code: 'wrong-password' });
    await expect(openBackup(encrypted, 5, password)).rejects.toMatchObject({ code: 'too-large' });
    await expect(openBackup(new Blob(['plaintext']), 4096, password, true)).rejects.toMatchObject({ code: 'invalid-backup' });
    const input = new Uint8Array(await encrypted.arrayBuffer());
    input[8] = 5;
    await expect(openBackup(new Blob([input]), 4096, password)).rejects.toMatchObject({ code: 'unsupported-encryption' });
  });

  it('hashes the Dropbox empty sequence and rejects a cancelled computation', async () => {
    expect(await dropboxContentHash(new Blob())).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    const controller = new AbortController();
    controller.abort(new DropboxSyncError('cancelled'));
    await expect(dropboxContentHash(new Blob(['content']), controller.signal)).rejects.toMatchObject({ code: 'cancelled' });
  });
});
