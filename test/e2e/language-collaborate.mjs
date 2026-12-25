/* What a language service found, at a guest of a collaboration (etalii.adp spec 126, FR-044): the host shares the
   level that holds an HTML document and has it open as its text, which is when its language service checks it; a tag of it stops closing anything, and the guest's Problems say
   so as the host's do, until the file is put right. Each has a browser context of its own, connected through the
   tests' signalling relay on the loopback: node test/e2e/language-collaborate.mjs; it needs dist/pages/ and
   dist/workspace/ (npm run build). */
import '../git-settings.mjs';
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { copyOwn } from '../../scripts/own-files.mjs';
import { startRelay } from '../support/relay.mjs';
import { asText, errorsTo, expand, row } from './page.mjs';
import { serve } from './serve.mjs';
import { committed, equal, inIde, runner, startProgram } from './program.mjs';

const FOUND = '</b> closes no element that is open.';
const relay = await startRelay();
const site = await serve(resolve('dist/pages'));
const browser = await chromium.launch();
const { test, done } = runner(browser);

/* bypassCSP: the program lets a page reach signalling relays at wss: addresses alone, and the tests' relay on the
   loopback is a ws: one */
async function pageOf(errors) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    reducedMotion: 'reduce',
    bypassCSP: true,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  return page;
}
const told = page => page.locator('.prb > button', { hasText: FOUND });

await test('a guest is told what the HTML language found in a shared document, until it is put right', async ({
  errors,
}) => {
  const program = await startProgram();
  try {
    const repository = join(program.home, 'adp');
    await copyOwn(join('examples', 'atlas-platform'), join(repository, 'examples', 'atlas-platform'));
    committed(repository);
    const host = await pageOf(errors);
    await inIde(host, program, repository, {}, 'examples/atlas-platform');
    const address = new URL(host.url());
    address.searchParams.set('collaborate-relay', relay.url);
    await host.goto(address.href);
    await host.waitForFunction(() => document.documentElement.classList.contains('ready'));
    await expand(host, 'Documentation');
    await row(host, 'Release notes').click();
    await asText(host);
    await host.locator('#st-language', { hasText: 'HTML language' }).waitFor();
    await host.locator('[data-tw="problems"]').first().click();
    equal(await told(host).count(), 0, 'what the host is told of the document as it is');

    await row(host, 'Documentation').click({ button: 'right' });
    await host.locator('.menu').getByText('Collaborate', { exact: true }).click();
    await host.locator('.dlg button.pri', { hasText: 'Start' }).click();
    /* the program's links open the shared view at plicea.net: the same page, served here */
    const { search, hash } = new URL(await host.locator('#co-running .co-address').first().inputValue());
    await host.locator('.dlg button[data-x]').click();
    await row(host, 'Release notes').click();
    await asText(host);

    const guest = await pageOf(errors);
    await guest.goto(`${site.url}collaborate/${search}${hash}`);
    await guest.locator('#co-name').fill('Ana');
    await guest.locator('#joinForm button.pri').click();
    await row(guest, 'Release notes').click({ timeout: 20_000 });
    await guest.locator('[data-tw="problems"]').first().click();
    equal(await told(guest).count(), 0, 'what the guest is told of the document as it is');

    const file = join(repository, 'examples/atlas-platform/documentation/release-notes.html');
    const was = await readFile(file, 'utf8');
    await writeFile(file, `${was}</b>\n`);
    await told(host).waitFor();
    await told(guest).waitFor();
    equal(/HTML/.test((await told(guest).textContent()) ?? ''), true, 'who found it, as the guest is told');
    if (process.env.SCREENSHOT) {
      await guest.screenshot({ path: process.env.SCREENSHOT });
    }
    equal(await told(guest).locator('.act').count(), 0, 'what the guest can do about it');

    await writeFile(file, was);
    await told(host).waitFor({ state: 'detached' });
    await told(guest).waitFor({ state: 'detached' });
    await guest.context().close();
    await host.context().close();
  } finally {
    await program.stop();
  }
});

await relay.close();
await site.close?.();
process.exit(done('tests of the findings of a language service in a collaboration, in a browser'));
