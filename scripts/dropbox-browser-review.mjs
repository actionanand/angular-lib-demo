import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { chromium } from 'playwright';

const before = process.argv.includes('--before');
const bundle = resolve('dist/ngx-testing-app/browser');
const screenshots = resolve(process.env.DROPBOX_REVIEW_DIR ?? 'dist/dropbox-sync-review');
const axeScript = process.env.DROPBOX_AXE_SCRIPT;
const widths = [320, 360, 375, 390, 430, 768, 1024, 1440];
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml', '.png': 'image/png' };
mkdirSync(screenshots, { recursive: true });

const server = createServer((request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname.replace(/^\/angular-lib-demo(?=\/|$)/, '');
  const file = resolve(bundle, '.' + pathname);
  if (file !== bundle && !file.startsWith(bundle + sep)) {
    response.writeHead(403).end();
    return;
  }
  const asset = existsSync(file) && statSync(file).isFile() ? file : join(bundle, 'index.html');
  response.setHeader('Content-Type', mime[extname(asset)] ?? 'application/octet-stream');
  createReadStream(asset).pipe(response);
});
await new Promise(resolveServer => server.listen(0, '127.0.0.1', resolveServer));
const channel = process.env.DROPBOX_CHROME_CHANNEL;
let browser;

try {
  browser = await chromium.launch(channel ? { channel } : {});
  const url = `http://127.0.0.1:${server.address().port}/angular-lib-demo/dropbox-sync`;

  async function open(width, colorScheme = 'light') {
    const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme });
    await page.goto(url);
    await page.locator('ng-ar-dropbox-sync').waitFor();
    return page;
  }

  async function capture(page, title) {
    await page.screenshot({ path: join(screenshots, title + '.png'), animations: 'disabled', fullPage: before });
    if (axeScript && !before) {
      await page.addScriptTag({ path: axeScript });
      const violations = await page.evaluate(async () => (await window.axe.run('ng-ar-dropbox-sync', {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
      })).violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) })));
      assert.deepEqual(violations, [], title);
    }
  }

  const button = (page, name) => page.locator('ng-ar-dropbox-sync').getByRole('button', { name, exact: true });
  const modal = page => page.locator('ng-ar-dropbox-sync').getByRole('dialog');
  async function translatedModal(page, state, tamil, sanskrit) {
    const languages = [['ta', tamil], ['sa', sanskrit], ['en', null]];
    for (const [language, name] of languages) {
      // The host can change language while the modal is open.
      await page.getByLabel('Language').evaluate((select, value) => {
        select.value = value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }, language);
      if (name) {
        await modal(page).getByRole('heading', { name, exact: true }).waitFor();
        await capture(page, `${state}-${language}`);
      }
    }
  }

  if (before) {
    const page = await open(390);
    await capture(page, 'before-mobile');
  } else {
    for (const width of widths) {
      const page = await open(width);
      await button(page, 'Settings').waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `overflow at ${width}`);
      await button(page, 'Connect Dropbox').click();
      await button(page, 'Settings').click();
      await modal(page).getByLabel('Frequency').selectOption('weekly');
      await modal(page).getByRole('button', { name: 'Tuesday' }).click();
      const bounds = await modal(page).boundingBox();
      assert.ok(bounds && bounds.x >= 0 && bounds.x + bounds.width <= width + 1, `dialog bounds at ${width}`);
      if (width === 390) {
        await capture(page, 'settings');
        await translatedModal(page, 'settings', 'அமைப்புகள்', 'विन्यासः');
      }
      await page.keyboard.press('Escape');
      assert.equal(await modal(page).count(), 0);
      assert.ok(await button(page, 'Settings').evaluate(element => element === document.activeElement));
      if (width === 390) {
        await page.getByLabel('Language').selectOption('ta');
        await button(page, 'அமைப்புகள்').waitFor();
        await page.getByLabel('Language').selectOption('sa');
        await button(page, 'विन्यासः').waitFor();
        await page.getByLabel('Language').selectOption('en');
        await button(page, 'Settings').click();
        assert.equal(await modal(page).getByLabel('Frequency').inputValue(), 'manual');
        await modal(page).getByLabel('Frequency').selectOption('weekly');
        await modal(page).getByLabel('Preferred time').fill('05:45');
        await modal(page).getByRole('button', { name: 'Tuesday' }).click();
        await modal(page).getByRole('button', { name: 'Save settings' }).click();
        await button(page, 'Settings').click();
        assert.equal(await modal(page).getByLabel('Preferred time').inputValue(), '05:45');
        assert.equal(await modal(page).getByRole('button', { name: 'Tuesday' }).getAttribute('aria-pressed'), 'true');
        await page.keyboard.press('Escape');
      }
      if (width === 390 || width === 1440) await capture(page, width === 390 ? 'mobile-light' : 'desktop');
      await page.close();
    }
    const dark = await open(390, 'dark');
    await button(dark, 'Connect Dropbox').click();
    await capture(dark, 'mobile-dark');
    await dark.getByLabel('Require password').check();
    await dark.getByLabel('Compress backups').check();
    await button(dark, 'Create backup').click();
    const setup = modal(dark);
    await setup.getByLabel('New password', { exact: true }).fill('short');
    assert.equal(await setup.getByRole('button', { name: 'Set backup password' }).isEnabled(), false);
    await setup.getByLabel('New password', { exact: true }).fill('Orbit!Demo7');
    await setup.getByLabel('Confirm new password', { exact: true }).fill('Orbit!Demo8');
    assert.equal(await setup.getByRole('button', { name: 'Set backup password' }).isEnabled(), false);
    await setup.getByLabel('Confirm new password', { exact: true }).fill('Orbit!Demo7');
    assert.ok(await setup.locator('.met').count());
    await setup.getByRole('button', { name: 'Show confirmation password' }).click();
    await setup.getByRole('button', { name: 'Hide confirmation password' }).waitFor();
    assert.equal(await setup.getByLabel('Confirm new password', { exact: true }).getAttribute('type'), 'text');
    await setup.getByRole('button', { name: 'Hide confirmation password' }).click();
    await capture(dark, 'password-setup');
    await dark.setViewportSize({ width: 320, height: 420 });
    await translatedModal(dark, 'password-setup', 'காப்புப்பிரதிக் கடவுச்சொல்லை அமை', 'सञ्चयप्रतिगुप्तशब्दं स्थापयन्तु');
    const canScroll = await setup.evaluate(dialog => dialog.scrollHeight > dialog.clientHeight
      && dialog.getBoundingClientRect().bottom <= window.innerHeight);
    assert.ok(canScroll, 'Password setup remains scrollable at constrained viewport height');
    await setup.getByRole('button', { name: 'Set backup password' }).scrollIntoViewIfNeeded();
    await capture(dark, 'password-setup-constrained');
    await dark.setViewportSize({ width: 390, height: 900 });
    await setup.getByRole('button', { name: 'Set backup password' }).click();
    await dark.locator('.history-row').waitFor();
    await capture(dark, 'backup-history');
    await dark.locator('.history-row').click();
    await modal(dark).getByRole('button', { name: 'Replace local data' }).waitFor();
    await capture(dark, 'restore-review');
    await translatedModal(dark, 'restore-review', 'மீட்டெடுப்பை முன்னோட்டமிடவும்', 'पुनर्स्थापनस्य पूर्वदृश्यम्');
    await dark.keyboard.press('Escape');
    await dark.getByLabel('Interrupt next backup').check();
    await button(dark, 'Create backup').click();
    await dark.locator('ng-ar-dropbox-sync').getByRole('alert').waitFor();
    await dark.locator('ng-ar-dropbox-sync').locator('button.refresh').click();
    await button(dark, 'Abandon pending upload').click();
    await modal(dark).getByRole('button', { name: 'Abandon pending upload' }).click();
    assert.equal(await dark.locator('.history-row').count(), 1);
    await dark.getByLabel('Simulate network error').check();
    await dark.locator('ng-ar-dropbox-sync').locator('button.refresh').click();
    await dark.locator('ng-ar-dropbox-sync').getByRole('alert').waitFor();
    await dark.getByLabel('Simulate network error').uncheck();
    await dark.locator('ng-ar-dropbox-sync').locator('button.refresh').click();
    await dark.locator('.history-row').first().waitFor();
    await dark.close();

    const slow = await open(390);
    await button(slow, 'Connect Dropbox').click();
    await slow.getByLabel('Slow backup').check();
    await button(slow, 'Create backup').click();
    const loading = slow.locator('ng-ar-dropbox-sync ng-ar-backup-loading-overlay dialog[open]');
    await loading.getByRole('status').filter({ hasText: 'Uploading' }).waitFor();
    await capture(slow, 'browser-progress');
    await loading.getByRole('button', { name: 'Cancel' }).click();
    await slow.locator('ng-ar-dropbox-sync').getByRole('alert').filter({ hasText: 'The operation was cancelled.' }).waitFor();
    assert.equal(await slow.locator('.history-row').count(), 0);
    await slow.close();

    const history = await open(390);
    await history.getByRole('button', { name: 'Create password-protected demo history' }).click();
    await history.getByText(/Demo passwords are/).waitFor();
    await button(history, 'Connect Dropbox').click();
    await modal(history).getByLabel('Backup password', { exact: true }).waitFor();
    await capture(history, 'password-unlock');
    await translatedModal(history, 'password-unlock', 'காப்புப்பிரதிகளைத் திற', 'सञ्चयप्रतीः उद्घाटयन्तु');
    await modal(history).getByLabel('Backup password', { exact: true }).fill('Incorrect!Password7');
    await modal(history).getByRole('button', { name: 'Unlock backups' }).click();
    await modal(history).getByRole('alert').waitFor();
    await modal(history).getByLabel('Backup password', { exact: true }).fill('Orbit!Demo7');
    await modal(history).getByRole('button', { name: 'Unlock backups' }).click();
    await modal(history).getByRole('button', { name: 'Replace local data' }).waitFor();
    await history.keyboard.press('Escape');
    await history.locator('.history-row').last().click();
    await modal(history).getByLabel('Backup password', { exact: true }).fill('Maple!Demo5');
    await modal(history).getByRole('button', { name: 'Unlock backups' }).click();
    await modal(history).getByRole('button', { name: 'Replace local data' }).waitFor();
    const notes = history.getByRole('region', { name: 'Sample notes' });
    await notes.getByText('A second revision from this demo.').waitFor();
    await modal(history).getByRole('button', { name: 'Replace local data' }).click();
    await notes.getByText('A second revision from this demo.').waitFor({ state: 'detached' });
    await history.locator('.history-row').first().click();
    await modal(history).getByRole('button', { name: 'Replace local data' }).waitFor();
    console.log(`Passed ${widths.length} widths, three languages, keyboard focus, schedule, password setup and unlock, historical restore, pending upload, network failure and cancellation`);
    if (axeScript) console.log('Passed axe WCAG A/AA checks for captured component states');
  }
} finally {
  await browser?.close();
  server.close();
}
