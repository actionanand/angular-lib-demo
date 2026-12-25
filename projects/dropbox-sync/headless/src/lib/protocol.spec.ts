import { DropboxSyncError } from './contracts';
import { dropboxContentHash, encodeBackup, openBackup, sealBackup } from './protocol';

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

  it('reads the upstream 1.4.1 Unicode ARGZ and v3 vectors', async () => {
    const clear = 'Native backup fixture: தமிழ் · संस्कृतम् · 🌿\n'.repeat(3);
    const frame = fromHex('4152475a0d0a1a0a010100000000000000ea1f8b08000000000000fff34b2cc92c4b55484a4cce2e2d5048cbac28292d4ab55278b06ec98375eb1eacdbff60dd9607eb7b150e6d5778b064c783254d207269ef8325531f2c6d7eb064c98325eb1e2c054b7f98dfb39fcb6f109b0600544597c9ea000000');
    const envelope = fromHex('415244530d0a1a0a03000927c0000102030405060708090a0b0c0d0e0f10111213141516170000000000000077a21c1dc84b78a111084eaf99a3da1135ef78e58ed5840a7b01d329d5d3a2a23b99ae8e32413e845fb797bf5faf1214a21c15eadb3f674628ffbf8c89224f0e5af8cf36237e2b0abc4fb3c477b9f7773f23fbe5f4afafdd34875384325f538556bd8515824b04a2a231b1203db9ba5ff96a7f0fc44352f0f775afeda4258600308f0e358a72fda63cf2a439678f630ad62cf1d6d6c6a5c1');
    expect(await (await openBackup(new Blob([frame]), 4096)).text()).toBe(clear);
    expect(await (await openBackup(new Blob([envelope]), 4096, 'Sól-सुरक्षित-🔒-backup')).text()).toBe(clear);
    await expect(openBackup(new Blob([envelope]), 4096, 'wrong')).rejects.toMatchObject({ code: 'wrong-password' });
    envelope[envelope.length - 1] ^= 1;
    await expect(openBackup(new Blob([envelope]), 4096, 'Sól-सुरक्षित-🔒-backup')).rejects.toMatchObject({ code: 'wrong-password' });
  });

  it('caps decoded data independently and rejects malformed or concatenated gzip members', async () => {
    const original = new Blob(['local-record\n'.repeat(4500)]);
    const stored = await encodeBackup(original, 1024, 80_000, undefined, true);
    const bytes = new Uint8Array(await stored.arrayBuffer());
    expect(stored.size).toBeLessThan(1024);
    expect(await (await openBackup(stored, 1024, undefined, false, undefined, 80_000)).text())
      .toBe(await original.text());
    await expect(openBackup(stored, 1024, undefined, false, undefined, 500)).rejects.toMatchObject({ code: 'too-large' });
    const extra = new Blob([bytes.slice(0, -8), Uint8Array.of(0), bytes.slice(-8)]);
    const concatenated = new Blob([bytes, bytes.slice(18)]);
    const corruptFooter = bytes.slice();
    corruptFooter[corruptFooter.length - 8] ^= 1;
    const flags = bytes.slice();
    flags[21] = 8;
    for (const malformed of [extra, concatenated, new Blob([corruptFooter]), new Blob([flags]), stored.slice(0, -1)]) {
      await expect(openBackup(malformed, 4096, undefined, false, undefined, 80_000))
        .rejects.toMatchObject({ code: 'invalid-backup' });
    }
  });

  it('round trips empty and incompressible inputs through authenticated v3', async () => {
    const password = 'Élan-தமிழ்-🔒';
    for (const input of [new Uint8Array(), crypto.getRandomValues(new Uint8Array(1300))]) {
      const stored = await encodeBackup(new Blob([input]), 4096, 2000, password, true);
      const opened = await openBackup(stored, 4096, password, true, undefined, 2000);
      expect(new Uint8Array(await opened.arrayBuffer())).toEqual(input);
      await expect(openBackup(stored.slice(0, -1), 4096, password)).rejects.toMatchObject({ code: 'invalid-backup' });
    }
  });
});
