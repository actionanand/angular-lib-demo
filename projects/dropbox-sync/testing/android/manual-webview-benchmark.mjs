import { createEnvironmentInjector } from '@angular/core';
import { registerPlugin } from '@capacitor/core';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { ManualBackupService, provideManualBackup } from '@ng-ar/manual-backup';

const mib = 1024 ** 2;
const fixture = registerPlugin('ManualSuiteFixture');

async function digest(blob) {
  const hash = sha256.create();
  for (let offset = 0; offset < blob.size; offset += mib) {
    hash.update(new Uint8Array(await blob.slice(offset, offset + mib).arrayBuffer()));
  }
  return bytesToHex(hash.digest());
}

async function makeSnapshot(size) {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 800;
  const surface = canvas.getContext('2d');
  const receipts = [];
  for (let index = 0; index < 8; index++) {
    surface.fillStyle = '#efebdb';
    surface.fillRect(0, 0, canvas.width, canvas.height);
    surface.fillStyle = '#252525';
    surface.font = '24px monospace';
    surface.fillText(`SYNTHETIC RECEIPT ${index + 1}`, 30, 58);
    for (let line = 0; line < 21; line++) {
      surface.fillText(`Fixture item ${line + 1}       ${((index + line + 1) * 1.37).toFixed(2)}`, 30, 118 + 30 * line);
    }
    const image = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.88));
    if (!image) throw Error('Fixture JPEG encoding failed');
    receipts.push(image);
  }

  const metadata = {
    schema: 1, currency: 'USD', settings: { theme: 'green', locale: 'en', receipts: true },
    wallets: ['Fixture cash', 'Fixture checking', 'Fixture travel'],
    categories: ['Fixture groceries', 'Fixture transport', 'Fixture supplies'],
    receipts: receipts.map(receipt => ({ bytes: receipt.size, mime: 'image/jpeg' })),
    transactions: Array.from({ length: 3000 }, (_, index) => ({
      id: index, day: index % 28 + 1, cents: index * 137 % 40000,
      wallet: index % 3, category: (index + 1) % 3, receipt: index % receipts.length,
    })),
  };
  const metadataBytes = new Blob([JSON.stringify(metadata), '\n']);
  let receiptOffset = metadataBytes.size;
  const receiptRanges = receipts.map(receipt => {
    const start = receiptOffset;
    receiptOffset += receipt.size;
    return { start, end: receiptOffset };
  });
  const header = new Blob([metadataBytes, ...receipts]);
  // Seeded fixture padding models camera noise and compressible record runs.
  // Repeated random blocks are larger than the compressor's dictionary.
  const noise = new Uint8Array(mib);
  let seed = 0x5a1db299;
  for (let index = 0; index < noise.length; index++) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    noise[index] = seed & 255;
  }
  const group = new Blob([noise, new Uint8Array(mib), ...receipts]);
  const remaining = size - header.size;
  return {
    blob: new Blob([header, ...Array(Math.floor(remaining / group.size)).fill(group), group.slice(0, remaining % group.size)]),
    receiptRanges,
  };
}

export function installManualWebViewBenchmark(app) {
  let finish;
  window.runManualWebViewBenchmark = async (size, compressionEnabled, filename) => {
    if (finish) throw Error('Fixture benchmark already running');
    if (![1, 64, 129, 192].includes(size)) throw Error('Invalid synthetic size');
    const { blob: original, receiptRanges } = await makeSnapshot(size * mib);
    const receiptHashes = blob => Promise.all(receiptRanges.map(({ start, end }) => digest(blob.slice(start, end))));
    const originalSha256 = await digest(original);
    const originalReceiptSha256 = await receiptHashes(original);
    const samples = { original: await fixture.fileMetrics() };
    let local = original;
    let revision = 1;
    let restoredSha256;
    let restoredReceiptSha256;
    const adapter = {
      async snapshot() { return { bytes: local, revision: String(revision), fingerprint: String(revision) }; },
      async preview(incoming) {
        if (incoming.size !== original.size) throw Error('Fixture preview length mismatch');
        return { summary: 'Synthetic receipt backup', canReplace: true, canMerge: false };
      },
      async applyRestore(incoming, mode, expected, signal) {
        const hash = await digest(incoming);
        const incomingReceipts = await receiptHashes(incoming);
        signal.throwIfAborted();
        if (incomingReceipts.some((value, index) => value !== originalReceiptSha256[index])) {
          throw Error('Fixture restore changed a JPEG receipt');
        }
        if (mode !== 'replace' || expected !== String(revision) || hash !== originalSha256) {
          throw Error('Fixture restore failed integrity or revision check');
        }
        local = incoming;
        revision++;
        restoredSha256 = hash;
        restoredReceiptSha256 = incomingReceipts;
      },
    };
    const injector = createEnvironmentInjector(provideManualBackup({ appName: 'Synthetic Receipts',
      namespace: 'manual-benchmark', adapter, nativeFiles: {}, filename: () => filename, compressionEnabled,
      requireEncryptedRestore: true }), app.injector);
    const service = injector.get(ManualBackupService);
    finish = () => injector.destroy();
    try {
      const secret = 'Synthetic receipts travel with apricots';
      await service.whenAuthorizationReady();
      const state = await service.refreshPasswordState();
      if (state === 'not-configured') await service.setPassword(secret, secret);
      else await service.resetPassword(secret, secret, true);
      const started = performance.now();
      const prepared = await service.prepare();
      const prepareMs = Math.round(performance.now() - started);
      samples.prepared = await fixture.fileMetrics();
      if (await service.save(prepared.id) !== 'saved') throw Error('Fixture document save cancelled');
      service.discardPrepared(prepared.id);
      local = new Blob(['Synthetic data replaced before restore']);
      revision++;
      const selected = await service.pickNativeBackup();
      if (!selected || selected.name !== filename) throw Error('Fixture document selection mismatch');
      const restoreStarted = performance.now();
      const review = await service.preview(selected);
      samples.review = await fixture.fileMetrics();
      await service.restore(review.id, 'replace', true);
      const restoreMs = Math.round(performance.now() - restoreStarted);
      return { originalBytes: original.size, encryptedBytes: prepared.size, compressionEnabled,
        prepareMs, restoreMs, originalSha256, restoredSha256, originalReceiptSha256, restoredReceiptSha256, samples };
    } finally { finish(); finish = undefined; }
  };
  window.manualBenchmarkMetrics = () => fixture.fileMetrics();
}
