import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const packages = ['svg-icon', 'md-input', 'input', 'bg-svg', 'popover', 'dropdown', 'select', 'toggle', 'directives',
  'backup-core', 'dropbox-sync', 'manual-backup', 'backup-ui'];
const dependencies = { input: ['svg-icon'], 'dropbox-sync': ['backup-core'], 'manual-backup': ['backup-core'],
  'backup-ui': ['backup-core', 'dropbox-sync', 'manual-backup'] };
const requested = process.argv.slice(2);
const selected = requested.length ? [...new Set(requested)] : packages;
for (const name of selected) {
  if (!packages.includes(name)) throw new Error(`Unknown library: ${name}`);
}
const minimum = '22.0.0';
const root = process.cwd();
const npm = process.env.npm_execpath;
if (!npm) throw new Error('Run this script with npm run pack:libs');

const tempRoot = tmpdir();
const staging = mkdtempSync(join(tempRoot, 'ng-ar-release-'));

function runNpm(args) {
  const result = spawnSync(process.execPath, [npm, ...args], { cwd: staging, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`npm ${args.join(' ')} failed with status ${result.status}`);
}

try {
  const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  for (const dependency of Object.keys(manifest.dependencies)) {
    if (dependency.startsWith('@angular/')) manifest.dependencies[dependency] = minimum;
  }
  manifest.devDependencies['@angular/compiler-cli'] = minimum;
  manifest.devDependencies['ng-packagr'] = minimum;
  writeFileSync(join(staging, 'package.json'), JSON.stringify(manifest, null, 2));

  for (const name of ['angular.json', 'tsconfig.json', 'projects']) {
    cpSync(join(root, name), join(staging, name), {
      recursive: true,
      filter: source => !source.split(/[\\/]/).includes('__screenshots__'),
    });
  }
  runNpm(['install', '--no-audit']);
  const required = new Set(selected);
  for (const name of required) for (const dependency of dependencies[name] ?? []) required.add(dependency);
  if (required.size === packages.length) {
    runNpm(['run', 'build:libs']);
  } else {
    for (const name of packages.filter(name => required.has(name))) {
      runNpm(['exec', '--', 'ng', 'build', name, '--configuration', 'production']);
    }
  }
  const destination = join(root, 'dist');
  mkdirSync(destination, { recursive: true });
  runNpm(['pack', ...selected.map(name => `./dist/${name}`), '--pack-destination', destination]);
} finally {
  if (dirname(staging) === tempRoot) rmSync(staging, { recursive: true, force: true });
}
