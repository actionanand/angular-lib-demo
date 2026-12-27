import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

const apk = process.argv[2];
const app = 'io.ngar.dropboxfixture';
const name = 'ngar-maven160-fixture.ards';
const xmlPath = '/sdcard/ngar-maven160-window.xml';
const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8', timeout: 20_000 }).trim();
const expected = 'synthetic Maven 1.6.0 file';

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

async function tap(label) {
  let ids = [];
  let node;
  try {
    node = await until(() => {
      adb('shell', 'rm', '-f', xmlPath);
      try {
        adb('shell', 'uiautomator', 'dump', '--compressed', xmlPath);
        const nodes = adb('shell', 'cat', xmlPath).match(/<node\b[^>]*>/g) ?? [];
        ids = [...new Set(nodes.flatMap(tag => tag.match(/resource-id="([^"]+)"/u)?.[1] ?? []))];
        return nodes.find(tag => tag.includes('enabled="true"') &&
          (tag.includes(`text="${label}"`) || tag.includes(`content-desc="${label}"`) ||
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
  const bounds = node.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
  assert(bounds, 'Document control has no bounds');
  const [, x1, y1, x2, y2] = bounds.map(Number);
  adb('shell', 'input', 'tap', String(Math.round((x1 + x2) / 2)), String(Math.round((y1 + y2) / 2)));
}

assert(apk, 'Provide the exact packed debug fixture APK');
adb('install', '-r', apk);
adb('shell', 'am', 'start', '-n', `${app}/.MainActivity`);
const pid = await until(() => {
  try {
    const value = adb('shell', 'pidof', app);
    return /^\d+$/.test(value) && adb('shell', 'cat', '/proc/net/unix').includes(`webview_devtools_remote_${value}`) ? value : undefined;
  } catch { return undefined; }
}, 'the debuggable fixture WebView');
const port = adb('forward', 'tcp:0', `localabstract:webview_devtools_remote_${pid}`);
let socket;
let deviceFile;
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
  const prepared = await evaluate(`(async () => {
    const namespace = 'manual-fixture';
    const native = (method, options) => window.Capacitor.nativePromise('NgArManualBackup', method, options);
    const { authorization } = await native('bindAuthorization', { namespace });
    window.callManualTest = (method, options) => native(method, { namespace, authorization,
      maximumBytes: 65536, maxDecodedBackupBytes: 65536, passwordProtection: false, compressionEnabled: false, ...options });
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
  assert.equal(await until(() => evaluate('window.pendingSave'), 'provider write result'), 'saved');
  deviceFile = adb('shell', `find /sdcard/Download /sdcard/Documents -name '${name}' 2>/dev/null || true`);
  assert.match(deviceFile, /^\/sdcard\/(?:Download|Documents)\/ngar-maven160-fixture\.ards$/u);
  assert.equal(adb('shell', `cat '${deviceFile}'`), expected);
  assert.equal(await evaluate("callManualTest('cancelDocument',{ requestId:'document-save' }).then(x=>x.accepted)"), false);

  for (const request of ['document-cancelled', 'document-picked']) {
    await evaluate(`window.pendingPick = null; callManualTest('pick', {requestId:${JSON.stringify(request)},fileBacked:true})
      .then(value=>window.pendingPick=value, error=>window.pendingPick=error.code); true`);
    await until(() => top(/documentsui/i), 'system restore picker');
    if (request === 'document-cancelled') {
      assert.equal(await evaluate("callManualTest('cancelDocument',{ requestId:'document-cancelled' }).then(x=>x.accepted)"), true);
      assert.equal(await until(() => evaluate('window.pendingPick'), 'exact cancellation'), 'CANCELLED');
      adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
      await until(() => top(/io\.ngar\.dropboxfixture/), 'return from cancelled picker');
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
  console.log('Android file-backed document save, exact cancellation and read-back passed');
} finally {
  socket?.close();
  adb('forward', '--remove', `tcp:${port}`);
  adb('shell', 'rm', '-f', xmlPath);
  if (deviceFile && /^\/sdcard\/(?:Download|Documents)\/ngar-maven160-fixture\.ards$/u.test(deviceFile)) {
    adb('shell', 'rm', '-f', deviceFile);
  }
}
