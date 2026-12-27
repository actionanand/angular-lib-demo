import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, createReadStream, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { chromium } from 'playwright';

const npm = process.env.npm_execpath;
if (!npm) throw new Error('Run with npm exec -- node scripts/dropbox-packed-angular.mjs [archive]');
const angular = process.env.DROPBOX_ANGULAR_VERSION ?? '22.0.0';
const zoned = process.env.DROPBOX_USE_ZONE === '1';
const version = JSON.parse(readFileSync(new URL('../projects/dropbox-sync/package.json', import.meta.url), 'utf8')).version;
const root = mkdtempSync(join(tmpdir(), 'ng-ar-dropbox-angular-'));
const archive = resolve(process.argv[2] ?? `dist/ng-ar-dropbox-sync-${version}.tgz`);
const coreArchive = join(dirname(archive), `ng-ar-backup-core-${version}.tgz`);
copyFileSync(archive, join(root, 'candidate.tgz'));
if (existsSync(coreArchive)) copyFileSync(coreArchive, join(root, 'backup-core.tgz'));
writeFileSync(join(root, 'package.json'), JSON.stringify({
  private: true, type: 'module', dependencies: {
    '@angular/common': angular, '@angular/compiler': angular, '@angular/core': angular,
    '@angular/platform-browser': angular, '@capacitor/core': '8.7.1', '@lucide/angular': '1.91.0',
    ...(zoned ? { 'zone.js': '0.16.0' } : {}),
    '@ng-ar/dropbox-sync': 'file:candidate.tgz', esbuild: '0.28.2', rxjs: '7.8.2', tslib: '2.9.1',
    ...(existsSync(coreArchive) ? { '@ng-ar/backup-core': 'file:backup-core.tgz' } : {}),
  },
}));
writeFileSync(join(root, 'index.html'), '<!doctype html><html lang="en"><title>Independent Angular 22.0.0 consumer</title><script type="module" src="/bundle.js"></script>');
writeFileSync(join(root, 'consumer.mjs'), `
${zoned ? "import 'zone.js';" : ''}
import '@angular/compiler';
import { createEnvironmentInjector, provideZoneChangeDetection, provideZonelessChangeDetection } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { DropboxSyncService, MockDropboxTransport, provideDropboxSync } from '@ng-ar/dropbox-sync';

const app = await createApplication({ providers: [${zoned ? 'provideZoneChangeDetection()' : 'provideZonelessChangeDetection()'}] });
let current = 'synthetic record'.repeat(100), revision = 1;
let compressionEnabled;
const remote = new MockDropboxTransport();
const injector = createEnvironmentInjector(provideDropboxSync({
  appName: 'Independent fixture', namespace: 'packed', directory: '/packed', prefix: 'Packed',
  get compressionEnabled() { return compressionEnabled; },
  passwordProtection: true, maxDecodedBackupBytes: 8192,
  adapter: {
    async snapshot() { return { bytes: new Blob([current]), revision: String(revision), fingerprint: current }; },
    async preview(data) { return { summary: await data.text() }; },
    async applyRestore(data, mode, expected) {
      if (mode !== 'replace' || expected !== String(revision)) throw Error('guard');
      current = await data.text();
      revision++;
    },
  },
}, remote), app.injector);
const sync = injector.get(DropboxSyncService);
const original = current;
await sync.connect();
await sync.createBackup('Synthetic!2026', 'Synthetic!2026');
const [file] = sync.history();
const stored = await remote.download(file, 8192, new AbortController().signal);
const header = new Uint8Array(await stored.slice(0, 9).arrayBuffer());
if (header[8] !== 3 || stored.size >= original.length) throw Error('Expected a smaller ARDS v3 backup');
compressionEnabled = false;
await sync.syncNow();
if (sync.history().length !== 1) throw Error('Compression toggle uploaded unchanged data');
current = 'changed';
revision++;
await sync.previewRestore(file);
await sync.restore('replace');
if (current !== original) throw Error('Restore bytes changed');
document.body.textContent = 'PACKED_ANGULAR_PASS';
injector.destroy();
app.destroy();
`);

for (const args of [
  [npm, 'install', '--no-audit'],
  ['--input-type=module', '-e', "import '@angular/compiler'; const pkg = await import('@ng-ar/dropbox-sync'); if (!pkg.DropboxSyncPanel) throw Error('Missing export')"],
  [npm, 'exec', '--', 'esbuild', 'consumer.mjs', '--bundle', '--platform=browser', '--format=esm', '--outfile=bundle.js'],
]) {
  const result = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit' });
  if (result.error || result.status !== 0) throw result.error ?? new Error(`Consumer step exited with status ${result.status}`);
}

const server = createServer((request, response) => {
  const script = request.url === '/bundle.js';
  response.setHeader('Content-Type', script ? 'text/javascript' : 'text/html');
  createReadStream(join(root, script ? 'bundle.js' : 'index.html')).pipe(response);
});
await new Promise(onListen => server.listen(0, '127.0.0.1', onListen));
let browser;
try {
  const channel = process.env.DROPBOX_CHROME_CHANNEL;
  browser = await chromium.launch(channel ? { channel } : {});
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${server.address().port}`, { waitUntil: 'commit', timeout: 60_000 });
  try {
    await page.getByText('PACKED_ANGULAR_PASS').waitFor({ timeout: 60_000 });
  } catch (error) {
    if (errors.length) throw new Error(errors.join('\n'), { cause: error });
    throw error;
  }
  assert.deepEqual(errors, []);
  console.log(`Independent Angular ${angular} ${zoned ? 'Zone.js' : 'zoneless'} consumer verified encrypted compression, deduplication and exact restore`);
} finally {
  await browser?.close();
  server.close();
}
