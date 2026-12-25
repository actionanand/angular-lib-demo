import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const output = await build({
  entryPoints: ['projects/dropbox-sync/src/lib/protocol.ts'], bundle: true,
  platform: 'node', format: 'esm', write: false,
});
const { encodeBackup, openBackup } = await import('data:text/javascript;base64,' +
  Buffer.from(output.outputFiles[0].contents).toString('base64'));

const fixtures = {
  transactions: Array.from({ length: 1800 }, (_, index) => ({
    id: `transaction-${index}`, date: `2026-09-${String(index % 28 + 1).padStart(2, '0')}`,
    account: ['cash', 'checking', 'savings'][index % 3], category: ['groceries', 'transport', 'utilities'][index % 3],
    amountInCents: 400 + index * 17 % 38000, memo: 'Synthetic transaction', currency: 'INR',
  })),
  locations: Array.from({ length: 1800 }, (_, index) => ({
    id: `location-${index}`, name: `Synthetic place ${index % 80}`, latitude: -22 + index / 10000,
    longitude: 73 + index / 10000, tags: ['sample', 'walk'], visited: index % 3 === 0,
  })),
};

const browser = await chromium.launch();
let receipts;
try {
  const page = await browser.newPage();
  receipts = await page.evaluate(() => Array.from({ length: 3 }, (_, index) => {
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 1200;
    const context = canvas.getContext('2d');
    const paper = context.createImageData(canvas.width, canvas.height);
    let seed = index + 1;
    for (let pixel = 0; pixel < paper.data.length; pixel += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const shade = 220 + (seed >>> 27);
      paper.data.set([shade, shade - 3, shade - 7, 255], pixel);
    }
    context.putImageData(paper, 0, 0);
    context.fillStyle = '#202020';
    context.font = '32px monospace';
    context.fillText('SYNTHETIC RECEIPT', 70, 100);
    for (let line = 0; line < 26; line++) {
      context.fillText(`ITEM ${line + 1}             ${100 + line * (index + 1)}.00`, 70, 165 + line * 32);
    }
    return { id: `receipt-${index}`, jpeg: canvas.toDataURL('image/jpeg', 0.88).split(',')[1] };
  }));
} finally {
  await browser.close();
}

const limit = 8 * 1024 * 1024;
const password = 'Fixture!Measure4';
for (const [name, entries] of Object.entries({ ...fixtures, receipts })) {
  const original = JSON.stringify({ schema: name, version: 1, entries });
  const payload = new Blob([original]);
  const raw = await encodeBackup(payload, limit, limit, password);
  const compressed = await encodeBackup(payload, limit, limit, password, true);
  const decoded = await openBackup(compressed, limit, password, true, undefined, limit);
  assert.equal(await decoded.text(), original);
  console.log(`${name} ${payload.size} original bytes, ${raw.size} ARDS v1 bytes, ${compressed.size} ARDS v3 bytes, ` +
    `${decoded.size} decoded bytes, ${(compressed.size * 100 / raw.size).toFixed(1)}% of v1 stored size`);
}
console.log(`JPEG source bytes before base64: ${receipts.reduce((total, receipt) => total + Buffer.from(receipt.jpeg, 'base64').length, 0)}`);
console.log(`Node process peak RSS (cumulative, excludes Chromium): ${process.resourceUsage().maxRSS} KiB`);
