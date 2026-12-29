import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { copyFileSync, createReadStream, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const npm = process.env.npm_execpath;
if (!npm) throw Error('Run with npm run test:backup-packed -- [archive-directory]');

const directory = resolve(process.argv[2] ?? 'dist');
const angular = process.env.BACKUP_ANGULAR_VERSION ?? '22.0.0';
const axe = process.env.BACKUP_AXE_PATH;
const screenshots = process.env.BACKUP_SCREENSHOTS;
const zoned = process.env.BACKUP_USE_ZONE === '1';
if (!!axe !== !!screenshots) throw Error('Provide both BACKUP_AXE_PATH and BACKUP_SCREENSHOTS for browser review');
const suite = ['backup-ui', 'manual-backup', 'backup-core', 'dropbox-sync'];
const version = JSON.parse(readFileSync(new URL('../projects/backup-ui/package.json', import.meta.url), 'utf8')).version;
const packages = new Map(suite.map(name => {
  const archive = join(directory, `ng-ar-${name}-${version}.tgz`);
  const manifest = JSON.parse(execFileSync('tar', ['-xOzf', archive, 'package/package.json'], { encoding: 'utf8' }));
  assert.equal(manifest.name, `@ng-ar/${name}`);
  assert.equal(manifest.version, version);
  for (const [dependency, required] of Object.entries(manifest.dependencies ?? {})) {
    if (dependency.startsWith('@ng-ar/')) {
      assert(suite.includes(dependency.slice('@ng-ar/'.length)));
      assert.equal(required, version);
    }
  }
  return [manifest.name, { archive, manifest }];
}));

const registry = createServer((request, response) => {
  const path = decodeURIComponent(request.url ?? '').slice(1);
  const record = packages.get(path.replace(/\/candidate\.tgz$/, ''));
  if (!record) return response.writeHead(404).end();
  if (path.endsWith('/candidate.tgz')) {
    response.writeHead(200, { 'content-type': 'application/octet-stream' });
    return createReadStream(record.archive).pipe(response);
  }
  const { manifest } = record;
  response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({
    name: manifest.name,
    'dist-tags': { latest: manifest.version },
    versions: { [manifest.version]: {
      ...manifest, dist: { tarball: `${origin}/${encodeURIComponent(path)}/candidate.tgz` },
    } },
  }));
});
await new Promise(resolveListen => registry.listen(0, '127.0.0.1', resolveListen));
const origin = `http://127.0.0.1:${registry.address().port}`;
const root = mkdtempSync(join(tmpdir(), 'ng-ar-backup-consumer-'));
const run = async (command, args, cwd = root) => {
  const { stdout, stderr } = await promisify(execFile)(command, args, { cwd });
  if (stdout) process.stdout.write(stdout);
  if (stderr) process.stderr.write(stderr);
};

async function verifyStandalone(name, imports, expectedSuite, plugin) {
  const consumer = join(root, name);
  mkdirSync(consumer);
  copyFileSync(join(root, '.npmrc'), join(consumer, '.npmrc'));
  writeFileSync(join(consumer, 'package.json'), JSON.stringify({
    name: 'packed-' + name, private: true, type: 'module',
    dependencies: {
      ['@ng-ar/' + name]: version,
      '@angular/core': angular, '@angular/common': angular, '@angular/compiler': angular,
      '@capacitor/core': '8.7.1', '@lucide/angular': '1.91.0', rxjs: '7.8.2', tslib: '2.9.1',
      ...(plugin && process.env.BACKUP_CAPACITOR_SYNC === '1'
        ? { '@capacitor/cli': '8.7.1', '@capacitor/android': '8.7.1' } : {}),
    },
  }));
  await run(process.execPath, [npm, 'install', '--no-audit', '--no-fund'], consumer);
  const installed = JSON.parse(readFileSync(join(consumer, 'package-lock.json'), 'utf8')).packages;
  const actual = Object.entries(installed).filter(([path]) => path.includes('node_modules/@ng-ar/'));
  assert.deepEqual(actual.map(([path]) => path).sort(), expectedSuite.map(pkg => 'node_modules/@ng-ar/' + pkg).sort());
  for (const [, manifest] of actual) assert.equal(manifest.version, version);
  await run(process.execPath, ['--input-type=module', '-e', imports], consumer);

  if (plugin && process.env.BACKUP_CAPACITOR_SYNC === '1') {
    mkdirSync(join(consumer, 'www'));
    writeFileSync(join(consumer, 'www/index.html'), '<!doctype html><title>Standalone Android fixture</title>');
    writeFileSync(join(consumer, 'capacitor.config.json'), JSON.stringify({
      appId: 'io.ngar.' + name.replaceAll('-', ''), appName: 'Standalone Backup Fixture', webDir: 'www',
    }));
    const cli = join(consumer, 'node_modules/@capacitor/cli/bin/capacitor');
    await run(process.execPath, [cli, 'add', 'android'], consumer);
    await run(process.execPath, [cli, 'sync', 'android'], consumer);
    const plugins = JSON.parse(readFileSync(join(consumer, 'android/app/src/main/assets/capacitor.plugins.json'), 'utf8'));
    assert.deepEqual(plugins.filter(entry => entry.pkg.startsWith('@ng-ar/')).map(entry => entry.pkg), [plugin]);
  }
  console.log('Standalone packed ' + name + ' imports and dependency tree passed');
}

try {
  writeFileSync(join(root, '.npmrc'), `@ng-ar:registry=${origin}\n`);
  writeFileSync(join(root, 'package.json'), JSON.stringify({
    name: 'packed-backup-consumer', private: true, type: 'module',
    dependencies: {
      '@ng-ar/backup-ui': version,
      '@angular/core': angular, '@angular/common': angular, '@angular/compiler': angular,
      '@capacitor/core': '8.7.1', '@capacitor/cli': '8.7.1', '@capacitor/android': '8.7.1',
      '@lucide/angular': '1.91.0', rxjs: '7.8.2', tslib: '2.9.1',
      ...(axe ? { '@angular/platform-browser': angular, '@angular/router': angular } : {}),
      ...(axe && zoned ? { 'zone.js': '0.16.0' } : {}),
    },
    ...(axe ? { devDependencies: { '@angular/cli': '22.3.1', '@angular/build': '22.3.1',
      '@angular/compiler-cli': angular, typescript: '6.0.3' } } : {}),
  }));
  await run(process.execPath, [npm, 'install', '--no-audit', '--no-fund']);
  const installed = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')).packages;
  assert.deepEqual(Object.keys(installed).filter(name => name.includes('node_modules/@ng-ar/')).sort(),
    suite.map(name => `node_modules/@ng-ar/${name}`).sort());
  for (const name of suite) assert.equal(installed[`node_modules/@ng-ar/${name}`].version, version);
  const check = `
    import '@angular/compiler';
    import assert from 'node:assert/strict';
    import { BackupRestorePanel, DropboxSyncPanel, ManualBackupPanel, provideBackup } from '@ng-ar/backup-ui';
    import { DropboxSyncPanel as originalPanel, DropboxSyncService } from '@ng-ar/dropbox-sync';
    import { DropboxSyncService as headlessService } from '@ng-ar/dropbox-sync/headless';
    import { ManualBackupService } from '@ng-ar/manual-backup';
    assert(BackupRestorePanel && ManualBackupPanel && provideBackup && ManualBackupService);
    assert.equal(DropboxSyncService, headlessService);
    assert.equal(DropboxSyncPanel, originalPanel);
  `;
  await run(process.execPath, ['--input-type=module', '-e', check]);
  await verifyStandalone('backup-core', [
    "import '@angular/compiler';", "import assert from 'node:assert/strict';",
    "import { encodeBackup, openBackup } from '@ng-ar/backup-core';",
    "assert.equal(typeof encodeBackup, 'function'); assert.equal(typeof openBackup, 'function');",
  ].join('\n'), ['backup-core']);
  await verifyStandalone('manual-backup', [
    "import '@angular/compiler';", "import assert from 'node:assert/strict';",
    "import { ManualBackupService, provideManualBackup } from '@ng-ar/manual-backup';",
    "assert(ManualBackupService && provideManualBackup);",
  ].join('\n'), ['backup-core', 'manual-backup'], '@ng-ar/manual-backup');
  await verifyStandalone('dropbox-sync', [
    "import '@angular/compiler';", "import assert from 'node:assert/strict';",
    "import { DropboxSyncPanel, DropboxSyncService } from '@ng-ar/dropbox-sync';",
    "import * as headless from '@ng-ar/dropbox-sync/headless';",
    "assert(DropboxSyncPanel && headless.provideDropboxSync);",
    "assert.equal(DropboxSyncService, headless.DropboxSyncService);",
    "assert(!('DropboxSyncPanel' in headless));",
  ].join('\n'), ['backup-core', 'dropbox-sync'], '@ng-ar/dropbox-sync');
  if (axe && screenshots) {
    copyFileSync(new URL('../projects/ngx-testing-app/src/app/pages/library-demos/backup-suite-demo.ts', import.meta.url),
      join(root, 'backup-suite-demo.ts'));
    writeFileSync(join(root, 'index.html'), '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1"><title>Packed Backup Fixture</title>' +
      '<base href="/angular-lib-demo/"></head><body><fixture-root></fixture-root></body></html>');
    writeFileSync(join(root, 'main.ts'), `
      ${zoned ? "import 'zone.js';" : ''}
      import { Component, ${zoned ? 'provideZoneChangeDetection' : 'provideZonelessChangeDetection'} } from '@angular/core';
      import { bootstrapApplication } from '@angular/platform-browser';
      import { provideRouter, RouterOutlet } from '@angular/router';
      import { backupSuiteRoutes } from './backup-suite-demo';
      @Component({ selector: 'fixture-root', standalone: true, imports: [RouterOutlet], template: '<router-outlet />' })
      class FixtureRoot {}
      await bootstrapApplication(FixtureRoot, { providers: [
        ${zoned ? 'provideZoneChangeDetection()' : 'provideZonelessChangeDetection()'},
        provideRouter([{ path: 'backup-restore', children: backupSuiteRoutes }]),
      ] });
    `);
    writeFileSync(join(root, 'tsconfig.json'), JSON.stringify({
      compilerOptions: { target: 'ES2022', module: 'preserve', strict: true, experimentalDecorators: true },
      angularCompilerOptions: { strictTemplates: true }, files: ['main.ts'],
    }));
    writeFileSync(join(root, 'angular.json'), JSON.stringify({ version: 1, projects: {
      fixture: { root: '', projectType: 'application', architect: { build: {
        builder: '@angular/build:application', options: {
          browser: 'main.ts', tsConfig: 'tsconfig.json', index: 'index.html', outputPath: { base: 'browser', browser: '' },
        }, configurations: { production: { aot: true, optimization: true } },
      } } },
    } }));
    await run(process.execPath, [npm, 'exec', '--', 'ng', 'build', 'fixture', '--configuration', 'production']);
    await run(process.execPath, [fileURLToPath(new URL('./backup-ui-browser-review.mjs', import.meta.url)),
      join(root, 'browser'), resolve(axe), resolve(screenshots)]);
  }
  if (process.env.BACKUP_CAPACITOR_SYNC === '1') {
    mkdirSync(join(root, 'www'));
    writeFileSync(join(root, 'www/index.html'), '<html><head><title>Backup Fixture</title></head><body></body></html>');
    writeFileSync(join(root, 'capacitor.config.json'), JSON.stringify({
      appId: 'io.ngar.backuppacked', appName: 'Backup Fixture', webDir: 'www', loggingBehavior: 'none',
      includePlugins: ['@ng-ar/manual-backup', '@ng-ar/dropbox-sync'],
    }));
    const cli = join(root, 'node_modules/@capacitor/cli/bin/capacitor');
    await run(process.execPath, [cli, 'add', 'android']);
    await run(process.execPath, [cli, 'sync', 'android']);
    const plugins = JSON.parse(readFileSync(join(root, 'android/app/src/main/assets/capacitor.plugins.json'), 'utf8'));
    for (const name of ['@ng-ar/dropbox-sync', '@ng-ar/manual-backup']) {
      assert.equal(plugins.filter(plugin => plugin.pkg === name).length, 1, `${name} discovered exactly once`);
    }
  }
  console.log(`Packed Angular ${angular} consumer passed`);
} finally {
  registry.close();
  rmSync(root, { recursive: true, force: true });
}
