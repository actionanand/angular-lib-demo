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
  const bytes = readFileSync(archive);
  hashes.push(`${createHash('sha256').update(bytes).digest('hex')}  ${basename(archive)}`);
  candidates.push({ name, pkg, sourceReadme, sri: `sha512-${createHash('sha512').update(bytes).digest('base64')}` });
  console.error(`${name}@${version}: exact README (${sourceReadme.length} bytes), manifest and suite pins verified`);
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
