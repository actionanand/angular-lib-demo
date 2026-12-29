import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

const apk = process.argv[2];
const app = 'io.ngar.dropboxfixture';
const name = 'ngar-maven160-fixture.ards';
const xmlPath = '/sdcard/ngar-maven160-window.xml';
const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8', timeout: 20_000 }).trim();
const expected = 'synthetic Maven 1.6.1 file';
const webviewBenchmark = process.argv[3];
assert([undefined, '--receipt-smoke', '--large-receipts', '--biometrics'].includes(webviewBenchmark));

async function until(work, label, duration = 30_000) {
  const deadline = Date.now() + duration;
  while (Date.now() < deadline) {
    const value = await work();
    if (value) return value;
    await wait(400);
  }
  throw Error(`Timed out waiting for ${label}`);
}

function top(pattern) {
  return adb('shell', 'dumpsys', 'activity', 'activities').split('\n')
    .some(line => /topResumedActivity|mResumedActivity/.test(line) && pattern.test(line));
}

function uiNodes() {
  adb('shell', 'rm', '-f', xmlPath);
  adb('shell', 'uiautomator', 'dump', '--compressed', xmlPath);
  return adb('shell', 'cat', xmlPath).match(/<node\b[^>]*>/g) ?? [];
}

function tapNode(node) {
  const bounds = node.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
  assert(bounds, 'Android control has no bounds');
  const [, x1, y1, x2, y2] = bounds.map(Number);
  adb('shell', 'input', 'tap', String(Math.round((x1 + x2) / 2)), String(Math.round((y1 + y2) / 2)));
}

function captureDocumentDiagnostics(label) {
  const folder = process.env.DROPBOX_TRACE_DIR;
  if (!folder) return;
  mkdirSync(folder, { recursive: true });
  try {
    const controls = uiNodes().map(node => node.match(/resource-id="([^"]+)"/u)?.[1]).filter(Boolean);
    writeFileSync(join(folder, label + '.txt'), [...new Set(controls)].join('\n'));
    writeFileSync(join(folder, label + '.png'),
      execFileSync('adb', ['exec-out', 'screencap', '-p'], { timeout: 8000 }));
  } catch { /* Keep the original failure. */ }
}

async function tap(label) {
  let ids = [];
  let node;
  try {
    node = await until(() => {
      try {
        const nodes = uiNodes();
        ids = [...new Set(nodes.flatMap(tag => tag.match(/resource-id="([^"]+)"/u)?.[1] ?? []))];
        return nodes.find(tag => tag.includes('enabled="true"') &&
          (tag.toLowerCase().includes(`text="${label.toLowerCase()}"`) ||
            tag.toLowerCase().includes(`content-desc="${label.toLowerCase()}"`) ||
            (label === 'Save' && /resource-id="(?:android|[a-z.]*documentsui):id\/(?:button1|save_button)"/u.test(tag))));
      } catch { return undefined; }
    }, label);
  } catch (error) {
    if (process.env.DROPBOX_TRACE_DIR) {
      const folder = process.env.DROPBOX_TRACE_DIR;
      mkdirSync(folder, { recursive: true });
      writeFileSync(join(folder, 'api35-document-controls.txt'), ids.join('\n'));
      try {
        writeFileSync(join(folder, 'api35-document-failure.png'),
          execFileSync('adb', ['exec-out', 'screencap', '-p'], { timeout: 8000 }));
      } catch { /* Keep the original test error. */ }
    }
    throw error;
  }
  tapNode(node);
}

assert(apk, 'Provide the exact packed debug fixture APK');
adb('install', '-r', apk);
adb('shell', 'am', 'force-stop', app);
adb('shell', 'am', 'start', '-n', `${app}/.MainActivity`,
  '--ez', 'manual_webview_benchmark', 'true');
const pid = await until(() => {
  try {
    const value = adb('shell', 'pidof', app);
    return /^\d+$/.test(value) && adb('shell', 'cat', '/proc/net/unix').includes(`webview_devtools_remote_${value}`) ? value : undefined;
  } catch { return undefined; }
}, 'the debuggable fixture WebView');
const port = adb('forward', 'tcp:0', `localabstract:webview_devtools_remote_${pid}`);
let socket;
let deviceFile;
let freshEmulatorPin = false;
try {
  const page = await until(async () => {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(2000) });
      return (await response.json()).find(page => page.webSocketDebuggerUrl && page.url !== 'about:blank');
    } catch { return undefined; }
  }, 'the fixture page');
  socket = new WebSocket(page.webSocketDebuggerUrl);
  await until(() => socket.readyState === WebSocket.OPEN, 'DevTools socket');
  let sequence = 0;
  async function evaluate(expression) {
    const id = ++sequence;
    const { promise, resolve, reject } = Promise.withResolvers();
    function receive(event) {
      const message = JSON.parse(event.data);
      if (message.id !== id) return;
      if (message.error || message.result.exceptionDetails) reject(Error('Fixture JavaScript failed'));
      else resolve(message.result.result.value);
    }
    socket.addEventListener('message', receive);
    const timer = setTimeout(() => reject(Error('DevTools evaluation timed out')), 15_000);
    try {
      socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
      return await promise;
    } finally { clearTimeout(timer); socket.removeEventListener('message', receive); }
  }
  await until(() => evaluate('typeof window.Capacitor?.nativePromise === "function"'), 'the native bridge');
  if (webviewBenchmark === '--biometrics') {
    const syntheticPin = '246813';
    async function begin(method, argument) {
      const args = argument === undefined ? '' : JSON.stringify(argument);
      await evaluate(`window.biometricResult = null; Promise.resolve().then(() => fixtureBiometrics.${method}(${args}))
        .then(value => window.biometricResult = {value}, error => window.biometricResult = {error: error.code || error.message}); true`);
    }
    const outcome = () => until(() => evaluate('window.biometricResult'), 'biometric fixture result', 90_000);
    async function invoke(method, argument) {
      await begin(method, argument);
      return outcome();
    }
    async function expectSuccess(method, argument) {
      const response = await invoke(method, argument);
      assert(!response.error, `${method} failed with ${response.error}`);
      return response.value;
    }
    async function finger(id) {
      adb('emu', 'finger', 'touch', String(id));
      await wait(650);
      adb('emu', 'finger', 'remove');
    }
    async function expectPrompt(title) {
      await until(async () => {
        const premature = await evaluate('window.biometricResult');
        assert(!premature, `${title} resolved before its Android prompt appeared (${premature?.error ?? 'unexpected success'})`);
        try { return uiNodes().some(node => node.includes(`text="${title}"`)); } catch { return false; }
      }, `${title} Android biometric prompt`);
    }
    async function prompt(owner) {
      await begin(`authenticate${owner}`);
      await expectPrompt(`Verify ${owner === 'Manual' ? 'manual' : 'Dropbox'} fixture`);
    }
    async function awaitPromptDismissal() {
      await until(() => {
        const focused = adb('shell', 'dumpsys', 'window').split('\n')
          .some(line => line.includes('mCurrentFocus') && line.includes(`${app}/`) && line.includes('MainActivity'));
        if (!focused) return false;
        try { return !uiNodes().some(node => /text="Verify (manual|Dropbox) (fixture|expiry)"/u.test(node)); }
        catch { return false; }
      }, 'the fixture window to regain Android input focus');
    }
    async function verify(owner) {
      await prompt(owner);
      await finger(1);
      assert(!(await outcome()).error, `${owner} prompt did not verify`);
      await awaitPromptDismissal();
      await until(() => evaluate(`fixtureBiometrics.${owner.toLowerCase()}Verified()`), `${owner} WebView verified state`);
    }
    async function retired(owner) {
      await until(async () => (await evaluate(`fixtureBiometrics.${owner.toLowerCase()}Verified()`)) === false,
        `${owner} WebView proof retirement`, 75_000);
      if (owner === 'Manual') assert((await invoke('tryManualCommit')).error, 'Retired manual proof committed');
      else await expectSuccess('rejectUnverifiedDropboxProof', true);
    }
    assert.equal(adb('shell', 'getprop', 'ro.kernel.qemu'), '1', 'Use a fresh synthetic emulator for enrollment');
    await until(() => evaluate('typeof window.fixtureBiometrics === "object"'), 'packed biometric fixture startup');
    await expectSuccess('setup');
    assert.deepEqual(await expectSuccess('availability', false), { manual: 'DISABLED', dropbox: 'DISABLED' });
    assert.deepEqual(await expectSuccess('availability', true), { manual: 'UNAVAILABLE', dropbox: 'UNAVAILABLE' });
    console.log('Both native scopes honor disabled policy and missing enrollment');
    assert.match(adb('shell', 'locksettings', 'set-pin', syntheticPin), /set to/i);
    freshEmulatorPin = true;
    adb('shell', 'input', 'keyevent', 'KEYCODE_WAKEUP');
    adb('shell', 'wm', 'dismiss-keyguard');
    const launch = adb('shell', 'am', 'start', '-a', 'android.settings.FINGERPRINT_ENROLL');
    assert(!/Error:|unable to resolve/i.test(launch), 'Android fingerprint settings could not be opened');
    let pinEntered = false;
    let screen = '';
    let controls = [];
    try {
      await until(async () => {
        const focus = adb('shell', 'dumpsys', 'window').split('\n').find(line => line.includes('mCurrentFocus')) ?? '';
        const component = focus.match(/(?:com\.android\.settings|com\.android\.systemui)\/[\w.$]+/u)?.[0] ?? 'unknown';
        if (component !== screen) console.log(`Fingerprint enrollment screen ${component}`);
        screen = component;
        let nodes;
        try { nodes = uiNodes(); } catch { return false; }
        controls = [...new Set(nodes.flatMap(node => node.match(/resource-id="([^" ]+)"/u)?.[1] ?? []))];
        const enabledButton = label => nodes.find(node => node.includes('enabled="true"') &&
          node.match(/text="([^"]*)"/u)?.[1].trim().toLowerCase() === label);
        const done = enabledButton('done');
        if (done && /FingerprintEnrollFinish/i.test(screen)) {
          tapNode(done);
          return true;
        }
        if (!pinEntered && (/(?:ConfirmLockPassword|NotificationShade)/i.test(screen) ||
            nodes.some(node => /(?:confirm_lock_password|password_entry|pinEntry|passwordEntry)"/i.test(node)))) {
          adb('shell', 'input', 'text', syntheticPin);
          adb('shell', 'input', 'keyevent', 'KEYCODE_ENTER');
          // Keyguard and the Settings confirmation are distinct PIN challenges.
          pinEntered = !/NotificationShade/i.test(screen);
          return false;
        }
        const next = ['more', 'i agree', 'agree', 'continue', 'next', 'start', 'set up'].map(enabledButton).find(Boolean);
        if (next) tapNode(next);
        else if (/FingerprintEnroll(?:FindSensor|Enrolling)/i.test(screen)) await finger(1);
        return false;
      }, 'synthetic fingerprint enrollment', 120_000);
    } catch (error) {
      const folder = process.env.DROPBOX_TRACE_DIR;
      if (folder) {
        mkdirSync(folder, { recursive: true });
        writeFileSync(join(folder, 'api35-fingerprint-enrollment.txt'), `${screen}\n${controls.join('\n')}\n`);
      }
      throw error;
    }
    adb('shell', 'am', 'start', '-n', `${app}/.MainActivity`, '--ez', 'manual_webview_benchmark', 'true');
    await until(() => top(/io\.ngar\.dropboxfixture/), 'fixture foreground after enrollment');
    assert.deepEqual(await expectSuccess('availability', true), { manual: 'AVAILABLE', dropbox: 'AVAILABLE' });
    adb('shell', 'svc', 'power', 'stayon', 'true');
    for (const scope of ['manual', 'dropbox']) {
      const label = scope === 'dropbox' ? 'Dropbox' : scope;
      await begin('verifyBiometricExpiry', scope);
      await expectPrompt(`Verify ${label} expiry`);
      await finger(1);
      await awaitPromptDismissal();
      const expired = await outcome();
      assert(!expired.error, `${label} Maven proof expiry failed with ${expired.error}`);
      assert(expired.value?.elapsedMs >= 60_000);
      console.log(`${label} native Maven grant rejected at ${expired.value.elapsedMs} ms with credentials and data preserved`);
    }
    await expectSuccess('availability', true);
    await verify('Manual');
    await retired('Manual');
    await verify('Manual');
    await expectSuccess('setPreference', false);
    await retired('Manual');
    await until(async () => await evaluate('fixtureBiometrics.manualAvailability()') === 'DISABLED', 'manual disabled state');
    await expectSuccess('setPreference', true);
    await until(async () => await evaluate('fixtureBiometrics.manualAvailability()') === 'AVAILABLE', 'manual re-enabled state');
    console.log('Manual packed WebView observed native expiry and preference retirement and can prompt again');
    await prompt('Manual');
    await finger(2);
    assert.equal(await evaluate('window.biometricResult'), null, 'Unenrolled finger completed the Manual prompt');
    await tap('Cancel');
    assert.equal((await outcome()).error, 'cancelled');
    await awaitPromptDismissal();
    await prompt('Manual');
    assert.equal(await evaluate('fixtureBiometrics.cancelManual()'), true);
    assert.equal((await outcome()).error, 'cancelled');
    await awaitPromptDismissal();
    console.log('Manual native prompt rejected an unregistered finger and handled dismissal and cancellation');
    await prompt('Manual');
    await finger(1);
    assert(!(await outcome()).error, 'Manual prompt did not verify');
    await awaitPromptDismissal();
    await expectSuccess('revokeManual');
    assert((await invoke('tryManualCommit')).error, 'Retired manual proof committed');
    await expectSuccess('availability', true);
    await prompt('Manual');
    await finger(1);
    assert(!(await outcome()).error, 'Manual prompt could not verify after new authorization');
    await awaitPromptDismissal();
    await expectSuccess('commitManual');
    console.log('Manual native prompt verified success, dismissal, cancellation, revocation and duplicate submission');
    await expectSuccess('availability', true);
    await expectSuccess('rejectUnverifiedDropboxProof');
    await verify('Dropbox');
    await retired('Dropbox');
    await verify('Dropbox');
    await expectSuccess('setPreference', false);
    await retired('Dropbox');
    await expectSuccess('setPreference', true);
    await verify('Dropbox');
    adb('shell', 'input', 'keyevent', 'KEYCODE_HOME');
    await until(async () => !(await top(/io\.ngar\.dropboxfixture/)), 'fixture backgrounded');
    adb('shell', 'am', 'start', '-n', `${app}/.MainActivity`, '--ez', 'manual_webview_benchmark', 'true');
    await until(() => top(/io\.ngar\.dropboxfixture/), 'fixture foreground after backgrounding');
    await retired('Dropbox');
    console.log('Dropbox packed WebView observed native expiry, preference and background retirement with its review preserved');
    await prompt('Dropbox');
    await finger(2);
    assert.equal(await evaluate('window.biometricResult'), null, 'Unenrolled finger completed the Dropbox prompt');
    await tap('Cancel');
    assert.equal((await outcome()).error, 'cancelled');
    await awaitPromptDismissal();
    await prompt('Dropbox');
    await evaluate('fixtureBiometrics.cancelDropbox()');
    assert.equal((await outcome()).error, 'cancelled');
    await awaitPromptDismissal();
    console.log('Dropbox native prompt rejected an unregistered finger and handled dismissal and cancellation');
    await prompt('Dropbox');
    await finger(1);
    assert(!(await outcome()).error, 'Dropbox prompt did not verify');
    await awaitPromptDismissal();
    assert((await invoke('commitDropbox', false)).error, 'Dropbox reset committed without explicit consent');
    await expectSuccess('commitDropbox', true);
    assert((await invoke('commitDropbox', true)).error, 'Dropbox biometric proof was replayed');
    console.log('Dropbox native prompt verified success, cancellation, explicit destructive consent and replay rejection');
  } else if (webviewBenchmark) {
    const measurements = [];
    const folder = process.env.DROPBOX_TRACE_DIR;
    if (folder) mkdirSync(folder, { recursive: true });
    await until(() => evaluate('typeof window.runManualWebViewBenchmark === "function"'), 'packed benchmark startup');
    const sizes = webviewBenchmark === '--large-receipts' ? [64, 129, 192] : [1];
    for (const size of sizes) {
      for (const compress of [true, false]) {
        const filename = `ngar-${size}-${compress ? 'compressed' : 'plain'}-receipts-fixture.ards`;
        const parameters = [size, compress, filename].map(value => JSON.stringify(value)).join(',');
        const findFile = () => adb('shell', `find /sdcard/Download /sdcard/Documents -name '${filename}' 2>/dev/null || true`);
        assert(!findFile(), `Synthetic document ${filename} already exists`);
        let peakJavaScriptBytes = 0;
        const sample = (stage) => {
          if (!folder) return;
          const renderers = adb('shell', 'ps', '-A', '-o', 'PID,RSS,NAME').split('\n')
            .filter(line => /(?:webview|chromium).*sandboxed_process/i.test(line));
          appendFileSync(join(folder, 'api35-webview-receipt-memory.txt'),
            `\n${filename} ${stage}\n${adb('shell', 'dumpsys', 'meminfo', '--local', app)}\n` +
            `Renderer PID RSS_KiB NAME\n${renderers.join('\n')}\n`);
        };
        async function result() {
          const state = await evaluate(`({ result: window.receiptBenchmarkResult, jsBytes: performance.memory?.usedJSHeapSize ?? 0 })`);
          peakJavaScriptBytes = Math.max(peakJavaScriptBytes, state.jsBytes);
          if (state.result?.error) throw Error(`Receipt benchmark failed with ${state.result.error}`);
          return state.result;
        }
        const documentMode = async label => until(async () => {
          await result();
          return top(/documentsui/i);
        }, label, 300_000);
        await evaluate(`window.receiptBenchmarkResult = null; runManualWebViewBenchmark(${parameters})
          .then(value => window.receiptBenchmarkResult = value,
            error => window.receiptBenchmarkResult = { error: error.code || error.message }); true`);
        sample('started');
        await documentMode('receipt save picker');
        try {
          if (/\bmInputShown=true\b/u.test(adb('shell', 'dumpsys', 'input_method'))) {
            adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
            await until(() => top(/documentsui/i), 'receipt save filename confirmed');
          }
          sample('prepared');
          await tap('Save');
          await until(() => {
            const path = findFile();
            if (!path) return false;
            assert.match(path, /^\/sdcard\/(?:Download|Documents)\/ngar-\d+-(?:compressed|plain)-receipts-fixture\.ards$/u);
            deviceFile = path;
            return true;
          }, 'saved fixture file');
          await documentMode('receipt restore picker');
          sample('picking');
          await tap(filename);
          const metrics = await until(result, 'transactional receipt restore', 300_000);
          sample('restored');
          assert.equal(metrics.originalSha256, metrics.restoredSha256);
          assert.equal(metrics.originalReceiptSha256.length, 8);
          assert.deepEqual(metrics.originalReceiptSha256, metrics.restoredReceiptSha256);
          const cleaned = await until(async () => {
            const state = await evaluate('manualBenchmarkMetrics()');
            return state.privateBytes === 0 && state;
          }, 'private staging cleanup');
          assert.equal(Number(adb('shell', 'stat', '-c', '%s', deviceFile)), metrics.encryptedBytes);
          const measurement = { ...metrics, peakSampledJavaScriptBytes: peakJavaScriptBytes, cleaned };
          measurements.push(measurement);
          console.log(JSON.stringify(measurement));
          if (folder) writeFileSync(join(folder, 'api35-webview-receipt-benchmark.json'), JSON.stringify(measurements, null, 2));
        } finally {
          if (deviceFile) adb('shell', 'rm', '-f', deviceFile);
          deviceFile = undefined;
        }
      }
      assert(measurements.at(-2).encryptedBytes < measurements.at(-1).encryptedBytes, 'Mixed synthetic dataset did not compress');
    }
  } else {
  const privateBytes = () => evaluate("window.Capacitor.nativePromise('ManualSuiteFixture', 'fileMetrics', {}).then(value => value.privateBytes)");
  const initialPrivateBytes = await privateBytes();
  const prepared = await evaluate(`(async () => {
    const namespace = 'manual-fixture';
    const native = (method, options) => window.Capacitor.nativePromise('NgArManualBackup', method, options);
    const { authorization } = await native('bindAuthorization', { namespace });
    window.callManualTest = (method, options) => native(method, { namespace, authorization,
      maximumBytes: 65536, maxDecodedBackupBytes: 65536, passwordProtection: false, compressionEnabled: false,
      restoreExtensions: ['ards'], ...options });
    const contents = ${JSON.stringify(expected)};
    const source = await callManualTest('beginFile', { size: contents.length, restore: false });
    try {
      await callManualTest('appendFile', { id: source.id, requestId: 'document-append', offset: 0, bytes: btoa(contents) });
      const output = await callManualTest('prepareFile', { id: source.id, requestId: 'document-prepare', filename: ${JSON.stringify(name)} });
      return output.id;
    } finally { await callManualTest('release', { id: source.id }); }
  })()`);
  assert.match(prepared, /^[a-f\d-]{36}$/u);
  await evaluate(`window.pendingSave = null; callManualTest('save', {id:${JSON.stringify(prepared)},requestId:'document-save'})
    .then(value=>window.pendingSave=value.delivery, error=>window.pendingSave=error.code); true`);
  await until(() => top(/documentsui/i), 'system save picker');
  if (/\bmInputShown=true\b/u.test(adb('shell', 'dumpsys', 'input_method'))) {
    adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
    await until(() => top(/documentsui/i), 'system save picker with keyboard closed');
  }
  await tap('Save');
  try {
    assert.equal(await until(() => evaluate('window.pendingSave'), 'provider write result'), 'saved');
  } catch (error) {
    captureDocumentDiagnostics('api35-provider-write-result');
    await evaluate("callManualTest('cancelDocument', { requestId: 'document-save' })").catch(() => undefined);
    await evaluate("callManualTest('release', { id:" + JSON.stringify(prepared) + " })").catch(() => undefined);
    throw error;
  }
  deviceFile = adb('shell', `find /sdcard/Download /sdcard/Documents -name '${name}' 2>/dev/null || true`);
  assert.match(deviceFile, /^\/sdcard\/(?:Download|Documents)\/ngar-maven160-fixture\.ards$/u);
  assert.equal(adb('shell', `cat '${deviceFile}'`), expected);
  assert.equal(await evaluate("callManualTest('cancelDocument',{ requestId:'document-save' }).then(x=>x.accepted)"), false);

  for (const request of ['document-cancelled', 'document-picked']) {
    await evaluate(`window.pendingPick = null; callManualTest('pick', {requestId:${JSON.stringify(request)},fileBacked:true,restoreExtensions:['ards']})
      .then(value=>window.pendingPick=value, error=>window.pendingPick=error.code); true`);
    await until(() => top(/documentsui/i), 'system restore picker');
    if (request === 'document-cancelled') {
      const beforeCancel = await privateBytes();
      assert.equal(await evaluate("callManualTest('cancelDocument',{ requestId:'document-cancelled' }).then(x=>x.accepted)"), true);
      assert.equal(await until(() => evaluate('window.pendingPick'), 'exact cancellation'), 'CANCELLED');
      adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
      await until(() => top(/io\.ngar\.dropboxfixture/), 'return from cancelled picker');
      await until(async () => await privateBytes() === beforeCancel, 'no additional staging after cancellation');
    } else {
      await tap(name);
      const picked = await until(() => evaluate('window.pendingPick'), 'new picker');
      assert.equal(picked.filename, name);
      const bytes = await evaluate(`(async () => {
        const source = ${JSON.stringify(picked.id)};
        const decoded = await callManualTest('decodeFile', { id:source, requestId:'document-decode' });
        try { return (await callManualTest('readFileChunk', { id:decoded.id, offset:0 })).bytes; }
        finally { await callManualTest('release', { id:decoded.id }); await callManualTest('release', { id:source }); }
      })()`);
      assert.equal(Buffer.from(bytes, 'base64').toString(), expected);
    }
  }
  await evaluate(`callManualTest('release', { id:${JSON.stringify(prepared)} })`);
  await until(async () => await privateBytes() === initialPrivateBytes, 'document staging returned to baseline');
  console.log('Android file-backed document save, exact cancellation, read-back and staging cleanup passed');
  }
} finally {
  socket?.close();
  adb('forward', '--remove', `tcp:${port}`);
  adb('shell', 'rm', '-f', xmlPath);
  if (freshEmulatorPin) adb('shell', 'locksettings', 'clear', '--old', '246813');
  if (deviceFile && /^\/sdcard\/(?:Download|Documents)\/ngar-maven160-fixture\.ards$/u.test(deviceFile)) {
    adb('shell', 'rm', '-f', deviceFile);
  }
}
