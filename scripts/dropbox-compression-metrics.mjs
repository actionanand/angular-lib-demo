import assert from 'node:assert/strict';
import { build } from 'esbuild';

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
const limit = 2 * 1024 * 1024;
const password = 'Fixture!Measure4';
for (const [name, entries] of Object.entries(fixtures)) {
  const original = JSON.stringify({ schema: name, version: 1, entries });
  const payload = new Blob([original]);
  const raw = await encodeBackup(payload, limit, limit, password);
  const compressed = await encodeBackup(payload, limit, limit, password, true);
  assert.equal(await (await openBackup(compressed, limit, password, true, undefined, limit)).text(), original);
  console.log(`${name} ${payload.size} original bytes, ${raw.size} ARDS v1 bytes, ${compressed.size} ARDS v3 bytes, ` +
    `${(compressed.size * 100 / raw.size).toFixed(1)}% of v1 stored size`);
}
