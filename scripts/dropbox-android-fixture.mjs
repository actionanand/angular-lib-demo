import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';

const npm = process.env.npm_execpath;
if (!npm) throw new Error('Run with npm run fixture:dropbox-android');
const args = process.argv.slice(2);
const modern = args.includes('--modern');
const prepareOnly = args.includes('--prepare-only');
const manualSuite = args.includes('--manual-suite');
const manualMemory = args.includes('--manual-memory');
const retryMavenRateLimit = args.includes('--retry-maven-rate-limit');
if (manualMemory && !manualSuite) throw Error('--manual-memory requires --manual-suite');
const version = JSON.parse(readFileSync(new URL('../projects/dropbox-sync/package.json', import.meta.url), 'utf8')).version;
const archive = resolve(args.find(arg => !arg.startsWith('--')) ?? `dist/ng-ar-dropbox-sync-${version}.tgz`);
const coreArchive = join(dirname(archive), `ng-ar-backup-core-${version}.tgz`);
const manualArchive = join(dirname(archive), `ng-ar-manual-backup-${version}.tgz`);
const fixture = fileURLToPath(new URL('../projects/dropbox-sync/testing/android/', import.meta.url));
const root = mkdtempSync(join(tmpdir(), 'ng-ar-dropbox-android-'));
console.log('Android test fixture', root);

function run(command, args, cwd = root, shell = false) {
  const output = spawnSync(command, args, { cwd, stdio: 'inherit', shell });
  if (output.error) throw output.error;
  if (output.status !== 0) throw new Error(command + ' failed with status ' + output.status);
}

function write(name, value) {
  writeFileSync(join(root, name), typeof value === 'string' ? value : JSON.stringify(value, null, 2));
}

function edit(name, transform) {
  const input = readFileSync(join(root, name), 'utf8');
  const next = transform(input);
  if (input === next) throw new Error('Capacitor fixture layout changed for ' + name);
  write(name, next);
}

copyFileSync(archive, join(root, 'dropbox-sync.tgz'));
if (existsSync(coreArchive)) copyFileSync(coreArchive, join(root, 'backup-core.tgz'));
if (manualSuite) copyFileSync(manualArchive, join(root, 'manual-backup.tgz'));
mkdirSync(join(root, 'www'));
copyFileSync(join(fixture, 'index.html'), join(root, 'www/index.html'));
copyFileSync(join(fixture, 'end-to-end.mjs'), join(root, 'end-to-end.mjs'));
if (manualSuite) {
  copyFileSync(join(fixture, 'manual-suite.mjs'), join(root, 'manual-suite.mjs'));
  copyFileSync(join(fixture, 'manual-webview-benchmark.mjs'), join(root, 'manual-webview-benchmark.mjs'));
  copyFileSync(join(fixture, 'biometric-fixture.mjs'), join(root, 'biometric-fixture.mjs'));
  edit('end-to-end.mjs', source => source.replace("import '@angular/compiler';",
    "import '@angular/compiler';\nimport { exerciseManualSuite, exerciseManualMemory, verifyManualCredentialAfterRestart } from './manual-suite.mjs';\nimport { installManualWebViewBenchmark } from './manual-webview-benchmark.mjs';\nimport { installBiometricFixture } from './biometric-fixture.mjs';")
    .replace("  await trace('reset_review_end');", `  await trace('reset_review_end');
  check(review.biometric === 'DISABLED', 'Disabled Dropbox biometric preference was not honored');`)
    .replace('const { session, preview }', 'const { session, preview, manualBenchmark }')
    .replace('if (session) await afterProcessRestart(sync, session);',
      "if (manualBenchmark) { installManualWebViewBenchmark(app); installBiometricFixture(app, sync); output.textContent = 'MANUAL_WEBVIEW_READY'; }\n  else if (session) { await verifyManualCredentialAfterRestart(app); await trace('manual_cold_password_pass'); await afterProcessRestart(sync, session); }")
    .replace('else await firstProcess(app, sync);',
      `else { await trace('manual_suite_begin'); await exerciseManualSuite(app); ${manualMemory ? 'await exerciseManualMemory(app);' : ''} await trace('manual_suite_pass'); await firstProcess(app, sync); }`));
}
write('package.json', {
  name: 'dropbox-sync-android-fixture', version: '1.0.0', private: true,
  dependencies: {
    '@angular/common': '22.0.0', '@angular/core': '22.0.0', '@angular/compiler': '22.0.0',
    '@angular/platform-browser': '22.0.0', '@capacitor/android': '8.7.1',
    '@capacitor/cli': '8.7.1', '@capacitor/core': '8.7.1', '@lucide/angular': '1.91.0',
    '@ng-ar/dropbox-sync': 'file:dropbox-sync.tgz', rxjs: '7.8.2', tslib: '2.9.1',
    ...(existsSync(coreArchive) ? { '@ng-ar/backup-core': 'file:backup-core.tgz' } : {}),
    ...(manualSuite ? { '@ng-ar/manual-backup': 'file:manual-backup.tgz', '@noble/hashes': '2.0.1' } : {}),
  },
  devDependencies: { esbuild: '0.28.2' },
});
write('capacitor.config.json', {
  appId: 'io.ngar.dropboxfixture', appName: 'Dropbox Sync Fixture', webDir: 'www',
  loggingBehavior: 'none',
});
run(process.execPath, [npm, 'install', '--no-audit']);
run(process.execPath, [npm, 'exec', '--', 'esbuild', 'end-to-end.mjs', '--bundle',
  '--platform=browser', '--format=esm', '--outfile=www/end-to-end.js']);
const cli = join(root, 'node_modules/@capacitor/cli/bin/capacitor');
run(process.execPath, [cli, 'add', 'android']);
edit('android/variables.gradle', text => text.replace('minSdkVersion = 24', 'minSdkVersion = 26'));
edit('android/build.gradle', text => text.replace(
  "classpath 'com.android.tools.build:gradle:8.13.0'",
  "classpath 'com.android.tools.build:gradle:" + (modern ? '9.3.1' : '8.13.0') +
    "'\n        classpath 'org.jetbrains.kotlin:kotlin-gradle-plugin:2.4.20'",
));
if (modern) {
  edit('android/gradle/wrapper/gradle-wrapper.properties', text => text
    .replace(/^distributionUrl=.*$/m, 'distributionUrl=https\\://downloads.gradle.org/distributions/gradle-9.5.0-bin.zip')
    .replace(/^networkTimeout=.*$/m, 'networkTimeout=60000')
    + '\ndistributionSha256Sum=553c78f50dafcd54d65b9a444649057857469edf836431389695608536d6b746\n');
}
edit('android/app/build.gradle', text => text
  .replace("apply plugin: 'com.android.application'", modern ? "apply plugin: 'com.android.application'" :
    "apply plugin: 'com.android.application'\napply plugin: 'org.jetbrains.kotlin.android'\n\ntasks.withType(org.jetbrains.kotlin.gradle.tasks.KotlinCompile).configureEach { compilerOptions.jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_21) }")
  .replace('defaultConfig {', "defaultConfig {\n        manifestPlaceholders['dropboxCallbackScheme'] = 'db-fixtureonly0000'")
  .replace('minifyEnabled false', 'minifyEnabled true\n            signingConfig signingConfigs.debug')
  .replace("'proguard-android.txt'", "'proguard-android-optimize.txt'")
  .replace('dependencies {', "dependencies {\n    implementation 'org.jetbrains.kotlinx:kotlinx-coroutines-android:1.10.2'"));
edit('android/app/src/main/AndroidManifest.xml', text => text
  .replace('<application', '<application android:name=".FixtureApplication"')
  .replace('</application>', '    <activity android:name=".WorkerActivity" android:exported="true" />\n    </application>'));
for (const file of ['FixtureApplication.kt', 'PersistentFixture.kt']) {
  copyFileSync(join(fixture, file), join(root, 'android/app/src/main/java/io/ngar/dropboxfixture', file));
}
if (manualSuite) {
  const app = 'android/app/src/main/java/io/ngar/dropboxfixture';
  edit(`${app}/FixtureApplication.kt`, source => source.replace(
    'class FixtureApplication : DropboxSyncApplication() {',
    `class FixtureApplication : DropboxSyncApplication(), io.github.actionanand.ngar.manualbackup.ManualBackupBiometricHost,
    io.github.actionanand.ngar.dropboxsync.DropboxBiometricResetHost {
    internal val manualCoordinator = com.actionanand.ar.dropboxsync.BackupAuthorizationCoordinator()
    private val dropboxCoordinator = com.actionanand.ar.dropboxsync.BackupAuthorizationCoordinator()
    private val dropboxAuthorization = dropboxCoordinator.authorize()
    internal val fixtureBiometrics = com.actionanand.ar.dropboxsync.BiometricResetPolicy(false)
    @Volatile internal var manualAuthorization: com.actionanand.ar.dropboxsync.BackupAuthorization? = manualCoordinator.authorize()
    @Volatile internal var manualGeneration: String? = "manual-fixture-initial"
    override fun manualBackupAccessGeneration(namespace: String) = manualGeneration.takeIf { namespace == "manual-fixture" || namespace == "manual-benchmark" }
    override fun manualBackupAuthorization(namespace: String) = manualAuthorization.takeIf { namespace == "manual-fixture" || namespace == "manual-benchmark" }
    override fun manualBackupBiometricPolicy(namespace: String) = fixtureBiometrics.takeIf { namespace == "manual-fixture" }
    override fun dropboxBackupAuthorization(namespace: String) = dropboxAuthorization.takeIf { namespace == "persistent" }
    override fun dropboxBiometricResetPolicy(namespace: String) = fixtureBiometrics.takeIf { namespace == "persistent" }
`));
  copyFileSync(join(fixture, 'ManualSuiteFixture.kt'), join(root, app, 'ManualSuiteFixture.kt'));
  copyFileSync(join(fixture, 'BiometricExpiryFixture.kt'), join(root, app, 'BiometricExpiryFixture.kt'));
  copyFileSync(join(fixture, 'ManualFileBenchmark.kt'), join(root, app, 'ManualFileBenchmark.kt'));
  edit(`${app}/PersistentFixture.kt`, source => source.replace('registerPlugin(FixtureControls::class.java)',
    'registerPlugin(FixtureControls::class.java)\n        registerPlugin(ManualSuiteFixture::class.java)')
    .replace('if (intent.getBooleanExtra("large_file", false)) {', `if (intent.getBooleanExtra("manual_benchmark", false)) {
            Log.i("BackupManualBenchmark", "start")
            lifecycleScope.launch {
                try {
                    val legacy = intent.getBooleanExtra("legacy_manual_benchmark", false)
                    val mib = intent.getIntExtra("legacy_manual_mib", 8)
                    check(mib == 8 || mib == 64)
                    val samples = withContext(Dispatchers.IO) { manualFileBenchmark(applicationContext, legacy, mib) }
                    check(samples.length() == if (legacy) 1 else 6)
                    Log.i("BackupManualBenchmark", "pass")
                    result.text = "MANUAL_BENCHMARK_PASS"
                } catch (cancelled: kotlinx.coroutines.CancellationException) { throw cancelled }
                catch (_: OutOfMemoryError) {
                    Log.i("BackupManualBenchmark", "failed type=OutOfMemoryError")
                    result.text = "MANUAL_BENCHMARK_FAIL"
                }
                catch (error: Exception) {
                    Log.i("BackupManualBenchmark", "failed type=\${error.javaClass.simpleName}")
                    result.text = "MANUAL_BENCHMARK_FAIL"
                }
            }
            return
        }
        if (intent.getBooleanExtra("large_file", false)) {`));
}
unlinkSync(join(root, 'android/app/src/main/java/io/ngar/dropboxfixture/MainActivity.java'));
run(process.execPath, [cli, 'sync', 'android']);
const android = join(root, 'android');
copyFileSync(join(fixture, 'verify-backup-maven.gradle'), join(android, 'app/verify-backup-maven.gradle'));
edit('android/app/build.gradle', source => source + "\napply from: 'verify-backup-maven.gradle'\n");
if (prepareOnly) process.exit(0);
const tasks = ['--no-daemon', ':app:dependencies', '--configuration', 'debugRuntimeClasspath',
  ':app:assembleDebug', ':app:assembleRelease', ':app:verifyBackupMaven', ':app:lintDebug',
  `-PexpectManualBackup=${manualSuite}`];
if (process.platform === 'win32') run('gradlew.bat', tasks, android, true);
else if (retryMavenRateLimit) {
  const build = () => {
    const result = spawnSync('bash', ['gradlew', ...tasks], { cwd: android, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
    if (result.stdout) process.stdout.write(result.stdout);
    if (result.stderr) process.stderr.write(result.stderr);
    if (result.error) throw result.error;
    return result;
  };
  let result = build();
  if (result.status !== 0 && /repo\.maven\.apache\.org[\s\S]*?status code 429/.test(`${result.stderr}\n${result.stdout}`)) {
    console.log('Maven Central rate-limited dependency resolution. Retrying this same fixture once after 45 seconds.');
    await wait(45_000);
    result = build();
  }
  if (result.status !== 0) throw new Error(`Gradle fixture failed with status ${result.status}`);
} else run('bash', ['gradlew', ...tasks], android);
console.log('Smoke test APK', modern
  ? join(android, 'app/build/outputs/apk/release/app-release.apk')
  : join(android, 'app/build/outputs/apk/debug/app-debug.apk'));
console.log('Debug APK', join(android, 'app/build/outputs/apk/debug/app-debug.apk'));
