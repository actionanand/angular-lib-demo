import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Run from an unpacked repository with Node and tar. Stdout is a sha256sum
// manifest; verification messages go to stderr, so the manifest is reusable.
const suite = ['backup-core', 'backup-ui', 'dropbox-sync', 'manual-backup'];
const args = process.argv.slice(2);
const registry = args.includes('--registry');
const dirs = args.filter(arg => arg !== '--registry');
assert(dirs.length <= 1 && !dirs.some(arg => arg.startsWith('-')),
  'Usage: node scripts/verify-backup-readmes.mjs [archive-directory] [--registry]');
const root = fileURLToPath(new URL('..', import.meta.url));
const directory = resolve(root, dirs[0] ?? 'dist');
const version = JSON.parse(readFileSync(join(root, 'projects/backup-ui/package.json'), 'utf8')).version;
const expectedEngines = {
  'backup-core': [],
  'backup-ui': ['backup-core', 'dropbox-sync', 'manual-backup'],
  'dropbox-sync': ['backup-core'],
  'manual-backup': ['backup-core'],
};
const extract = (archive, member) => execFileSync('tar', ['-xOzf', archive, member]);
const hashes = [];
const candidates = [];
for (const pkg of suite) {
  const name = `@ng-ar/${pkg}`;
  const source = join(root, 'projects', pkg);
  const sourceManifest = JSON.parse(readFileSync(join(source, 'package.json'), 'utf8'));
  const sourceReadme = readFileSync(join(source, 'README.md'));
  assert.equal(sourceManifest.name, name);
  assert.equal(sourceManifest.version, version);
  assert(sourceReadme.length > 1000, `${name}: source README is unexpectedly short`);
  const archive = join(directory, `ng-ar-${pkg}-${version}.tgz`);
  const members = new Set(execFileSync('tar', ['-tzf', archive], { encoding: 'utf8' }).trim().split('\n'));
  for (const member of ['package/LICENSE', 'package/README.md', 'package/package.json']) {
    assert(members.has(member), name + ': missing ' + member);
  }
  const unwanted = /(?:^|\/)(?:\.env(?:\.[^/]+)?|\.npmrc|[^/]+\.(?:spec\.[jt]s|jks|keystore|pem|p12))$/i;
  const unwantedDirectory = /(?:^|\/)(?:node_modules|testing|__tests__)(?:\/|$)/i;
  for (const member of members) {
    assert(member.startsWith('package/') && !member.split('/').includes('..') && !unwanted.test(member)
      && !unwantedDirectory.test(member),
      name + ': unexpected archive member ' + member);
  }
  const packedReadme = extract(archive, 'package/README.md');
  assert(packedReadme.equals(sourceReadme), `${name}: packed README differs from source`);
  const manifest = JSON.parse(extract(archive, 'package/package.json').toString('utf8'));
  assert.equal(manifest.name, name);
  assert.equal(manifest.version, version);
  assert.equal(manifest.homepage, sourceManifest.homepage);
  assert.equal(manifest.repository.directory, `projects/${pkg}`);
  const pinned = Object.keys(manifest.dependencies ?? {})
    .filter(dependency => dependency.startsWith('@ng-ar/')).sort();
  assert.deepEqual(pinned, expectedEngines[pkg].map(engine => `@ng-ar/${engine}`).sort(), `${name}: suite dependencies`);
  for (const dependency of pinned) assert.equal(manifest.dependencies[dependency], version);
  assert(!manifest.dependencies?.['zone.js'] && !manifest.peerDependencies?.['zone.js'],
    `${name}: Zone.js must not be a dependency`);
  const expectedExports = ['.', './package.json', ...(pkg === 'dropbox-sync' ? ['./headless'] : [])];
  assert.deepEqual(Object.keys(manifest.exports).sort(), expectedExports.sort(), name + ': public export keys');
  function verifyExport(value) {
    if (typeof value === 'string') {
      assert(value.startsWith('./') && members.has('package/' + value.slice(2)), name + ': missing export ' + value);
      return;
    }
    for (const condition of Object.values(value)) verifyExport(condition);
  }
  verifyExport(manifest.exports);
  const plugin = pkg === 'manual-backup' || pkg === 'dropbox-sync';
  assert.equal(members.has('package/android/build.gradle'), plugin, name + ': Android Gradle script');
  assert.equal(members.has('package/android/src/main/AndroidManifest.xml'), plugin, name + ': Android manifest');
  assert.equal([...members].some(member => /^package\/android\/src\/main\/java\/.*Plugin\.kt$/.test(member)),
    plugin, name + ': Android plugin source');
  if (plugin) {
    const gradle = extract(archive, 'package/android/build.gradle').toString('utf8');
    assert.match(gradle, /\bio\.github\.actionanand\.ar:dropbox-sync:1\.6\.1['"]/u);
    assert.match(gradle, /\bminSdk\s+26\b/u);
    assert(members.has('package/android/consumer-rules.pro'), name + ': Android consumer rules');
  }
  const modules = [...members].filter(member => member.startsWith('package/fesm2022/') && member.endsWith('.mjs'));
  assert(modules.length, name + ': missing ES modules');
  if (pkg !== 'backup-core') {
    assert(modules.some(member => extract(archive, member).toString('utf8').includes('ɵɵngDeclare')),
      name + ': expected Angular partial declarations');
  }
  const bytes = readFileSync(archive);
  hashes.push(`${createHash('sha256').update(bytes).digest('hex')}  ${basename(archive)}`);
  candidates.push({ name, pkg, sourceReadme, sri: `sha512-${createHash('sha512').update(bytes).digest('base64')}` });
  console.error(`${name}@${version}: exact README (${sourceReadme.length} bytes), exports, Android assets and suite pins verified`);
}
if (registry) {
  const normalize = text => text.replace(/\r\n/g, '\n');
  for (const { name, pkg, sourceReadme, sri } of candidates) {
    const url = `https://registry.npmjs.org/@ng-ar%2f${pkg}`;
    const response = await fetch(url, { headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
      signal: AbortSignal.timeout(30_000) });
    assert(response.ok, `${name}: registry returned HTTP ${response.status}`);
    const metadata = await response.json();
    assert.equal(metadata['dist-tags']?.latest, version, `${name}: latest tag`);
    assert.equal(metadata.versions?.[version]?.dist?.integrity, sri, `${name}: registry archive integrity`);
    assert.equal(metadata.readmeFilename?.toLowerCase(), 'readme.md', `${name}: missing registry README filename`);
    assert(normalize(metadata.readme ?? '') === normalize(sourceReadme.toString('utf8')),
      `${name}: registry README differs from source; report to npm Support before any further release`);
    console.error(`${name}@${version}: live registry README and tarball integrity verified; angular-22=${metadata['dist-tags']?.['angular-22'] ?? '(unset)'}`);
  }
}
console.log(hashes.join('\n'));
if (registry) console.error('Also inspect the four npmjs.com Readme tabs: registry metadata does not prove the website rendered it.');
