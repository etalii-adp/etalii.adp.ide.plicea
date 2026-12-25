/* What the checks found, at a guest of a collaboration (etalii.adp spec 124, FR-021): the host shares the group that
   holds a TypeScript component; a line of the component stops fitting, and the guest's page says so over the canvas and
   in its Problems as the host's does, until it fits again. The guest is offered neither Install nor Build. Each has a
   browser context of its own, connected through the tests' signalling relay on the loopback: node
   test/e2e/problems-collaborate.mjs; it needs dist/pages/ and dist/workspace/ (npm run build). */
import '../git-settings.mjs';
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { copyOwn } from '../../scripts/own-files.mjs';
import { startRelay } from '../support/relay.mjs';
import { errorsTo, expand, row } from './page.mjs';
import { serve } from './serve.mjs';
import { assert, committed, equal, inIde, runner, startProgram } from './program.mjs';

/* the compiler starts with the first check, which takes seconds on a runner */
const COMPILED = 60_000;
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
  page.setDefaultTimeout(10_000);
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  return page;
}
const says = (page, words) => page.locator('.types-checked').filter({ hasText: words }).waitFor({ timeout: COMPILED });

await test('a guest sees the type error of a shared component come and go, and is offered no build', async ({
  errors,
}) => {
  const program = await startProgram();
  try {
    const repository = join(program.home, 'adp');
    for (const name of ['atlas-platform', 'components']) {
      await copyOwn(join('examples', name), join(repository, 'examples', name));
    }
    committed(repository);
    const host = await pageOf(errors);
    await inIde(host, program, repository, {}, 'examples/atlas-platform');
    const address = new URL(host.url());
    address.searchParams.set('collaborate-relay', relay.url);
    await host.goto(address.href);
    await host.waitForFunction(() => document.documentElement.classList.contains('ready'));
    await expand(host, 'Components');
    await row(host, 'Live outage map').click();
    await says(host, 'No errors · TypeScript');
    await host.locator('.component-hammer').waitFor();

    await row(host, 'Components').click({ button: 'right' });
    await host.locator('.menu').getByText('Collaborate', { exact: true }).click();
    await host.locator('.dlg button.pri', { hasText: 'Start' }).click();
    /* the program's links open the shared view at plicea.net: the same page, served here */
    const { search, hash } = new URL(await host.locator('#co-running .co-address').first().inputValue());
    await host.locator('.dlg button[data-x]').click();

    const guest = await pageOf(errors);
    await guest.goto(`${site.url}collaborate/${search}${hash}`);
    await guest.locator('#co-name').fill('Ana');
    await guest.locator('#joinForm button.pri').click();
    await row(guest, 'Live outage map').click({ timeout: 20_000 });
    await says(guest, 'No errors · TypeScript');

    const file = join(repository, 'examples/components/outage-map/src/projection.ts');
    const was = await readFile(file, 'utf8');
    const now = was.replace('width / 2, height / 2', "width / 2, 'the middle'");
    assert(now !== was, 'the example has no line to break');
    await writeFile(file, now);
    await says(guest, '1 error · TypeScript');
    await guest.locator('.types-checked').click();
    const problem = guest.locator('.prb > button', { hasText: 'is not assignable to' });
    await problem.waitFor();
    equal((await problem.locator('.files').innerText()).trim(), 'src/projection.ts', 'the file the guest is told');
    if (process.env.SCREENSHOT) {
      await guest.screenshot({ path: process.env.SCREENSHOT });
    }
    equal(await problem.locator('.act').count(), 0, 'what the guest can do about it');
    equal(await guest.locator('.component-hammer, .component-download').count(), 0, 'the buttons that build');
    /* choosing it opens the file it is in, which the component shares as well, and the component still tells it */
    await problem.click();
    await guest.locator('.types-checked').waitFor({ state: 'detached' });
    await guest.locator('#doc .code', { hasText: "'the middle'" }).waitFor();
    await row(guest, 'Live outage map').click();
    await says(guest, '1 error · TypeScript');

    await writeFile(file, was);
    await problem.waitFor({ state: 'detached', timeout: COMPILED });
    await says(guest, 'No errors · TypeScript');
    await guest.context().close();
    await host.context().close();
  } finally {
    await program.stop();
  }
});

await relay.close();
await site.close?.();
process.exit(done('tests of the problems of a collaboration in a browser'));
