/* The colors a language has in its texts, as a person meets them in the online version of Plicea: an .adp has the
   default color scheme of IntelliJ IDEA in the light theme and in the dark one, and the panel of its language under
   Settings > Tools changes how an element looks, copies, renames and takes away a scheme, writes it as an .icls file of
   IntelliJ IDEA and reads one. It needs dist/ (npm run build): node test/e2e/language-colors.mjs. With SHOT=<folder>
   it keeps pictures there. */
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, row, viewAs } from './page.mjs';
import { equal, runner } from './program.mjs';
import { serve } from './serve.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);

const SHOT = process.env.SHOT;
const shoot = async (page, name) => {
  if (SHOT) {
    await page.screenshot({ path: join(SHOT, `${name}.png`) });
  }
};

/* the page, with an .adp open as text */
async function opened(page, site) {
  await page.goto(`${site.url}ide/index.html?backend=browser`);
  await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
  await row(page, 'Ingestion').waitFor();
  await viewAs(page, 'Ingestion', 'File System');
  await viewAs(page, 'Ingestion', 'Show All Files');
  await row(page, '.adp').dblclick();
  await page.locator('#doc .code', { hasText: 'kind: adp/structure-' }).waitFor();
}

/* how the first piece of the open text that says this looks */
const colorOf = (page, text) =>
  page
    .locator('#doc .code .lines span')
    .filter({ hasText: new RegExp(`^${text}$`) })
    .first()
    .evaluate(one => getComputedStyle(one).color);
const KEYS = { light: 'rgb(0, 51, 179)', dark: 'rgb(207, 142, 109)' };

/* the panel of the language, open in the settings */
async function panelOf(page, key) {
  await page.keyboard.press('Control+Alt+s');
  await page.locator('.st-page[data-page="Tools"]').click();
  const fold = page.locator(`.st-row[data-key="tools.${key}"] .st-fold`);
  if ((await fold.getAttribute('aria-expanded')) !== 'true') {
    await fold.click();
  }
  const panel = page.locator('.cs').first();
  await panel.scrollIntoViewIfNeeded();
  return panel;
}
const settled = async page => {
  await page.locator('.dlg button.pri', { hasText: 'OK' }).click();
  await page.locator('#settings').waitFor({ state: 'detached' });
};
const button = (panel, name) => panel.getByRole('button', { name, exact: true });
const editing = panel => panel.getByLabel('Scheme to edit').inputValue();

for (const theme of ['light', 'dark']) {
  await test(`the color scheme of a language in the ${theme} theme`, async ({ another, errors }) => {
    const site = await serve(resolve('dist/pages'));
    try {
      const context = await another();
      const page = await context.newPage();
      await page.emulateMedia({ colorScheme: theme });
      await page.setViewportSize({ width: 1500, height: 1000 });
      page.setDefaultTimeout(20000);
      errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
      await opened(page, site);
      equal(await colorOf(page, 'kind'), KEYS[theme], 'a key as IntelliJ IDEA shows it');
      await shoot(page, `colors-${theme}`);

      /* a click on a piece of the sample chooses its element, which gets a color of its own */
      const panel = await panelOf(page, 'adplang');
      const shipped = await editing(panel);
      equal(shipped, theme === 'light' ? 'Light' : 'Islands Dark', 'the scheme of the theme');
      equal(await button(panel, 'Restore Defaults').isDisabled(), true, 'nothing to take back');
      await panel
        .locator('.cs-sample span', { hasText: /^kind$/ })
        .first()
        .click();
      const inherit = panel.getByLabel(/^Inherit values from/);
      equal(await inherit.isChecked(), true, 'a key has the look of what it falls back to');
      await inherit.uncheck();
      const digits = panel.getByLabel('Foreground color, as hexadecimal digits');
      await digits.fill('#c02040');
      await digits.press('Tab');
      await shoot(page, `colors-panel-${theme}`);
      equal(await button(panel, 'Restore Defaults').isDisabled(), false, 'it can be taken back');

      /* the changed scheme is written as IntelliJ IDEA has it */
      const [file] = await Promise.all([page.waitForEvent('download'), button(panel, 'Export').click()]);
      equal(file.suggestedFilename(), `${shipped} changed.icls`, 'the name of the file');
      const text = await readFile(await file.path(), 'utf8');
      equal(text.includes(`<scheme name="${shipped} changed" version="142"`), true, 'what the file is');
      equal(text.includes('<option name="FOREGROUND" value="c02040"'), true, 'what was changed is in it');
      await settled(page);
      equal(await colorOf(page, 'kind'), 'rgb(192, 32, 64)', 'the open text at once');

      /* taken back, then read from the file as a scheme of its own, which the theme gets */
      await panelOf(page, 'adplang');
      await button(panel, 'Restore Defaults').click();
      await panel
        .locator('.cs-file')
        .setInputFiles({ name: 'broken.icls', mimeType: 'text/xml', buffer: Buffer.from('<a>') });
      await panel.locator('[role="alert"]', { hasText: 'broken.icls was not imported' }).waitFor();
      const icls = { name: 'mine.icls', mimeType: 'text/xml', buffer: Buffer.from(text) };
      await panel.locator('.cs-file').setInputFiles(icls);
      await panel.locator('[role="alert"]').waitFor({ state: 'detached' });
      equal(await editing(panel), `${shipped} changed`, 'the scheme that was read');
      await settled(page);
      equal(await colorOf(page, 'kind'), 'rgb(192, 32, 64)', 'the scheme that was read');

      /* a copy gets a name, with the keys of its field, and is taken away again */
      await panelOf(page, 'adplang');
      await button(panel, 'Duplicate').click();
      const copied = await editing(panel);
      await button(panel, 'Rename').click();
      const name = panel.getByLabel('New name of the scheme');
      await name.fill('Never');
      await name.press('Escape');
      equal(await editing(panel), copied, 'Escape leaves the name');
      await button(panel, 'Rename').click();
      await name.fill('Mine');
      await name.press('Enter');
      equal(await editing(panel), 'Mine', 'Enter gives the name');
      await button(panel, 'Delete').click();
      equal(await panel.getByLabel('Scheme to edit').locator('option', { hasText: 'Mine' }).count(), 0, 'it is gone');
      await panel.getByLabel(`In the ${theme} theme`).selectOption(shipped);
      await settled(page);
      equal(await colorOf(page, 'kind'), KEYS[theme], 'the scheme of IntelliJ IDEA again');
    } finally {
      await site.close();
    }
  });
}

process.exit(done('tests of the colors of the languages'));
