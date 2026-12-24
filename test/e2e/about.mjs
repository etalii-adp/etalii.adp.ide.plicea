/* Help, About Plicea, and the page of the open-source software it links to: node test/e2e/about.mjs

   The dialog shows the start page's picture, the version the build wrote (dist/VERSION), where it runs and the
   copyright; Copy and Close puts that on the clipboard; the link opens the page of the documentation, docs/open-source/, that lists the packages Plicea is made
   of, each license linked to a text that is there. It needs dist/ (npm run build). */
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo } from './page.mjs';
import { serve } from './serve.mjs';

const site = await serve(resolve('dist/pages'));
const browser = await chromium.launch();
const version = (await readFile('dist/pages/VERSION', 'utf8')).trim();
let failed = 0;
const assert = (ok, message) => {
  if (!ok) {
    throw new Error(message);
  }
};

async function test(name, body) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: site.url });
  const errors = [];
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  try {
    await body(page, context);
    assert(!errors.length, errors.join('\n'));
    console.log(`ok - ${name}`);
  } catch (error) {
    failed++;
    console.log(
      `not ok - ${name}\n  ${String(error?.stack ?? error)
        .split('\n')
        .join('\n  ')}`,
    );
  } finally {
    await context.close();
  }
}

const menuItem = (page, text) =>
  page.locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${text}")`) }).first();
const about = async page => {
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
  await page.locator('#menus button', { hasText: /^Help$/ }).click();
  await menuItem(page, 'About Plicea').click();
  return page.locator('.dlg', { has: page.locator('.about') });
};

await test('Help, About Plicea shows the picture, the version, where it runs and the copyright', async page => {
  const dialog = await about(page);
  await dialog.waitFor();
  assert((await dialog.locator('h2').textContent()) === 'About Plicea', 'the title');
  const text = await dialog.locator('.about-text').innerText();
  assert(text.includes(`Plicea ${version}`), `the version ${version} is not in: ${text}`);
  assert(/Built on \d+ \w+ \d{4}/.test(text), `the day it was built is not in: ${text}`);
  assert(/Runtime: Chrome [\d.]+ on /.test(text), `where it runs is not in: ${text}`);
  assert(text.includes('Copyright © 2026 Peter Vrenken'), `the copyright is not in: ${text}`);
  /* the cloud draws: some of its pixels are not empty */
  await page.waitForTimeout(400);
  const drawn = await dialog.locator('canvas.about-cloud').evaluate(canvas => {
    const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    let filled = 0;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i]) {
        filled++;
      }
    }
    return filled;
  });
  assert(drawn > 100, `the picture drew ${drawn} pixels`);
  await dialog.locator('button', { hasText: 'Copy and Close' }).click();
  await dialog.waitFor({ state: 'detached' });
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  assert(copied.startsWith(`Plicea ${version}\n`) && copied.includes('Peter Vrenken'), `copied: ${copied}`);
});

await test('the open-source link opens the list of packages, each license with its text', async (page, context) => {
  const dialog = await about(page);
  const [list] = await Promise.all([
    context.waitForEvent('page'),
    dialog.locator('a', { hasText: 'open-source software' }).click(),
  ]);
  await list.waitForLoadState();
  assert(list.url() === site.url + 'docs/open-source/', `the link opened ${list.url()}`);
  assert((await list.locator('h1').textContent()) === 'Open-source software', 'the heading');
  for (const name of ['preact', 'isomorphic-git', 'yaml', 'electron']) {
    assert(await list.locator('td > a', { hasText: new RegExp(`^${name}$`) }).count(), `${name} is not listed`);
  }
  const own = await list
    .locator('td:nth-child(3) a')
    .evaluateAll(links => links.map(link => link.getAttribute('href')).filter(href => href.startsWith('licenses/')));
  assert(own.length > 50, `only ${own.length} license texts`);
  for (const href of own.slice(0, 20)) {
    const answer = await list.request.get(new URL(href, list.url()).href);
    assert(answer.ok() && (await answer.text()).length > 100, `${href} answered ${answer.status()}`);
  }
  await dialog.locator('button', { hasText: /^Close$/ }).click();
  await dialog.waitFor({ state: 'detached' });
});

await browser.close();
site.close?.();
process.exit(failed ? 1 : 0);
