import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
const [root, axe, images] = process.argv.slice(2);
if (!root || !axe || !images) throw Error('Usage: node scripts/backup-ui-browser-review.mjs <production-browser-directory> <axe.min.js> <screenshots-directory>');
mkdirSync(images, { recursive: true });
const server = createServer((req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname.replace(/^\/angular-lib-demo\//, '');
  const path = resolve(root, pathname.replace(/^\//, ''));
  const file = path.startsWith(resolve(root) + '/') && existsSync(path) && statSync(path).isFile() ? path : join(root, 'index.html');
  res.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html');
  createReadStream(file).pipe(res);
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 850 }, acceptDownloads: true, reducedMotion: 'reduce' });
await page.addInitScript(() => Object.defineProperty(window, 'showSaveFilePicker', { value: undefined }));
const origin = 'http://127.0.0.1:' + server.address().port;
const route = path => page.goto(origin + '/angular-lib-demo/backup-restore' + path);
const report = [];
const downloads = mkdtempSync(join(tmpdir(), 'ng-ar-browser-backup-'));
const phrase = 'Fixture! Meadow river stones';
const scan = async name => {
  if (!await page.evaluate(() => !!window.axe)) await page.addScriptTag({ path: axe });
  const findings = await page.evaluate(async () => (await window.axe.run()).violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) })));
  report.push({ name, findings });
};
const holdEncryption = () => page.evaluate(() => {
  const subtle = crypto.subtle;
  const derive = subtle.deriveKey;
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  window.releaseBackupFixture = release;
  subtle.deriveKey = async (...args) => {
    subtle.deriveKey = derive;
    await gate;
    return derive.apply(subtle, args);
  };
});
async function verifyLoading(panel, image) {
  const overlay = panel.locator('ng-ar-backup-loading-overlay dialog[open]');
  await overlay.getByRole('status').filter({ hasText: 'Encrypting' }).waitFor();
  assert(await overlay.evaluate(dialog => {
    const box = dialog.getBoundingClientRect();
    return dialog === document.elementFromPoint(box.x + 5, box.y + 5) &&
      getComputedStyle(dialog, '::backdrop').backgroundColor !== 'rgba(0, 0, 0, 0)';
  }), 'The blocking dialog was not above the original dialog');
  await page.keyboard.press('Tab');
  assert(await overlay.evaluate(dialog => !document.activeElement?.closest('dialog') || dialog.contains(document.activeElement)),
    'Keyboard focus escaped to the original dialog');
  const sample = await overlay.locator('.loading-indicator').evaluate(async indicator => {
    const before = getComputedStyle(indicator).transform;
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    return { reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
      name: getComputedStyle(indicator).animationName,
      before, after: getComputedStyle(indicator).transform };
  });
  assert(sample.reduced && sample.name.includes('ng-ar-backup-loader-spin') && sample.before !== sample.after,
    `Spinner did not rotate under reduced motion: ${JSON.stringify(sample)}`);
  console.log(`${image} ${JSON.stringify(sample)}`);
  await scan(image);
  await page.screenshot({ path: join(images, `${image}.png`) });
  await page.evaluate(() => window.releaseBackupFixture());
  await overlay.waitFor({ state: 'hidden' });
}
try {
  await route('');
  await page.addStyleTag({ content: '@media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }' });
  const manual = page.locator('ng-ar-manual-backup');
  await manual.getByRole('button', { name: 'Create backup' }).waitFor();
  assert.equal(await page.locator('ng-ar-dropbox-sync').count(), 1);
  for (const width of [320,360,375,390,412,480,768,1024,1440]) {
    await page.setViewportSize({ width, height: 850 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Page overflow at ' + width);
  }
  await scan('combined desktop light');
  await page.screenshot({ path: join(images, 'combined-desktop-light.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 850 });
  await page.getByLabel('Theme').selectOption('dark');
  await scan('combined mobile dark');
  await page.screenshot({ path: join(images, 'combined-mobile-dark.png'), fullPage: true });
  await page.getByLabel('Language').selectOption('ta');
  await page.getByRole('heading', { name: 'காப்புப்பிரதி மற்றும் மீட்டமைப்பு' }).waitFor();
  await scan('combined Tamil');
  await page.getByLabel('Language').selectOption('sa');
  await page.getByRole('heading', { name: 'सञ्चयः पुनर्स्थापनं च' }).waitFor();
  await scan('combined Sanskrit');
  await page.getByLabel('Language').selectOption('en');
  const create = manual.getByRole('button', { name: 'Create backup' });
  await create.click();
  const dialog = manual.locator(':scope > dialog');
  await dialog.waitFor();
  const passwordField = dialog.locator('ng-ar-backup-password-field').first();
  const showPassword = passwordField.getByRole('button', { name: 'Show password' });
  await passwordField.locator('input[type="password"]').waitFor();
  for (const field of await dialog.locator('ng-ar-backup-password-field').all()) {
    // Read both rectangles in one layout. The mobile dialog can reposition
    // between separate Playwright calls as its viewport tracking settles.
    const boxes = await field.evaluate(element => {
      const input = element.querySelector('input')?.getBoundingClientRect().toJSON();
      const toggle = element.querySelector('button')?.getBoundingClientRect().toJSON();
      return { input, toggle };
    });
    const { input, toggle } = boxes;
    assert(input && toggle && toggle.x > input.x && toggle.right <= input.right
      && toggle.y >= input.y && toggle.bottom <= input.bottom,
      `Eye toggle is outside the input (${JSON.stringify(boxes)})`);
  }
  await showPassword.click();
  await passwordField.locator('input[type="text"]').waitFor();
  await passwordField.getByRole('button', { name: 'Hide password' }).click();
  await passwordField.locator('input[type="password"]').waitFor();
  const close = dialog.getByRole('button', { name: 'Close' });
  assert(await close.evaluate(button => button.offsetWidth === button.offsetHeight && getComputedStyle(button).borderRadius === '50%'),
    'Close button is not circular');
  assert(await dialog.getByRole('button', { name: 'Continue' }).evaluate(button =>
    Math.abs(button.getBoundingClientRect().right - button.parentElement.getBoundingClientRect().right) < 1), 'Continue is not right aligned');
  await scan('manual password setup');
  await page.screenshot({ path: join(images, 'manual-password-setup.png') });
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.activeElement?.matches('ng-ar-manual-backup section.card button.primary'));
  await create.click();
  await dialog.getByLabel('New password', { exact: true }).fill(phrase);
  await dialog.getByLabel('Confirm new password').fill(phrase);
  await holdEncryption();
  await dialog.getByRole('button', { name: 'Continue' }).click();
  await verifyLoading(manual, 'manual-encryption-overlay-mobile-dark');
  const save = dialog.getByRole('button', { name: 'Save to device' });
  await save.waitFor();
  await scan('destination dialog');
  await page.screenshot({ path: join(images, 'manual-destination.png') });
  const [, download] = await Promise.all([save.click(), page.waitForEvent('download')]);
  const filename = join(downloads, 'synthetic-backup.ards');
  await download.saveAs(filename);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Add demo note' }).click();
  const chooserPromise = page.waitForEvent('filechooser');
  await manual.getByRole('button', { name: 'Restore from file' }).click();
  await (await chooserPromise).setFiles(filename);
  await dialog.getByRole('button', { name: 'Replace data' }).waitFor();
  await scan('restore preview');
  await page.screenshot({ path: join(images, 'manual-restore-review.png') });
  await dialog.getByRole('button', { name: 'Replace data' }).click();
  await manual.getByRole('region', { name: 'Manual backup' }).getByText('Restore applied').waitFor();
  assert.equal(await page.getByRole('listitem').filter({ hasText: 'Sample note' }).count(), 0);
  await route('/manual');
  await manual.getByRole('button', { name: 'Create backup' }).waitFor();
  assert.equal(await page.locator('ng-ar-dropbox-sync').count(), 0);
  await scan('manual-only');
  await route('/dropbox');
  const dropbox = page.locator('ng-ar-dropbox-sync');
  await dropbox.waitFor();
  assert.equal(await manual.count(), 0);
  await scan('Dropbox-only');
  await page.addStyleTag({ content: '@media (prefers-reduced-motion: reduce) { * { animation: none !important; } }' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await dropbox.getByRole('button', { name: 'Connect Dropbox' }).click();
  await dropbox.getByRole('button', { name: 'Create backup' }).click();
  const setup = dropbox.locator('dialog').filter({ has: page.getByRole('heading', { name: 'Set backup password' }) });
  await setup.getByLabel('New password', { exact: true }).fill(phrase);
  await setup.getByLabel('Confirm new password').fill(phrase);
  assert(!/Passwords match/.test(await setup.textContent()));
  await scan('Dropbox password setup');
  await page.screenshot({ path: join(images, 'dropbox-password-setup-desktop.png') });
  await holdEncryption();
  await setup.getByRole('button', { name: 'Set backup password' }).click();
  await verifyLoading(dropbox, 'dropbox-encryption-overlay-desktop-light');
  await dropbox.getByText('Backup uploaded and verified', { exact: true }).waitFor();
  await route('/encrypted');
  await manual.getByRole('button', { name: 'Restore from file' }).waitFor();
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.getByLabel('Theme').selectOption('system');
  assert.equal(await manual.locator('.card').evaluate(element => getComputedStyle(element).backgroundColor),
    'rgb(23, 33, 28)');
  await scan('system dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.getByLabel('Theme').selectOption('host');
  assert.equal(await manual.locator('.card').evaluate(element => getComputedStyle(element).backgroundColor),
    'rgb(244, 240, 255)');
  await page.getByLabel('Custom restore message').check();
  const rawSelection = page.waitForEvent('filechooser');
  await manual.getByRole('button', { name: 'Restore from file' }).click();
  await (await rawSelection).setFiles({ name: 'renamed.ards', mimeType: 'application/octet-stream',
    buffer: Buffer.from(JSON.stringify(['Synthetic plaintext notes'])) });
  await manual.getByRole('region', { name: 'Manual backup' })
    .getByText('Choose a supported, authenticated notes backup.', { exact: true }).waitFor();
  assert.equal(await dialog.locator(':scope[open]').count(), 0);
  await scan('host theme and strict rejection');
  const encryptedSelection = page.waitForEvent('filechooser');
  await manual.getByRole('button', { name: 'Restore from file' }).click();
  await (await encryptedSelection).setFiles(filename);
  const historical = dialog.getByLabel('Password', { exact: true });
  await historical.fill(phrase);
  await dialog.getByRole('button', { name: 'Continue' }).click();
  await dialog.getByRole('button', { name: 'Replace data' }).click();
  await manual.getByRole('region', { name: 'Manual backup' }).getByText('Restore applied').waitFor();

  console.log(JSON.stringify(report, null, 2));
  assert(report.every(item => item.findings.length === 0), 'axe violations');
} finally {
  await browser.close();
  server.close();
  rmSync(downloads, { recursive: true, force: true });
}
