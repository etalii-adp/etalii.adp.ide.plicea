/* The work a tool does beside the service in the online version (etalii.adp spec 124, contracts/tool-worker.md): its
   service, in a SharedWorker, borrows a worker of a page. The built pages are served with one more tool, the test note
   (test/support/tools/), whose package has a worker.js: that file is not fetched before the first ask, the worker is
   kept for the next, work that fails is said, and work whose page is closed in the middle is done by another page. */
import { build } from 'esbuild';
import { cp, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { packageTool } from '../../scripts/tool-package.mjs';
import { assert, equal } from './program.mjs';
import { serve } from './serve.mjs';

const site = await mkdtemp(join(tmpdir(), 'tool-worker-'));
await cp('dist/pages', site, { recursive: true });
/* the test note among the packages, as tool-index.mjs lists one */
const packages = join(site, 'tools', 'packages');
const made = await packageTool(join('test', 'support', 'tools', 'test-note'), '0.0.1', join(site, 'made'));
const NOTE = 'test-note@0.0.1/';
await rename(made, join(packages, NOTE));
const listed = async (file, more) => {
  const text = await readFile(join(packages, file), 'utf8');
  const index = JSON.parse(text.replace(/^export default /, '').replace(/;\s*$/, ''));
  await writeFile(join(packages, file), `export default ${JSON.stringify(more(index))};\n`);
};
const one = { tool: 'test-note', version: '0.0.1', set: 'adp-users', package: NOTE };
const said = JSON.parse(await readFile(join(packages, NOTE, 'tool.json'), 'utf8'));
await listed('index.js', index => ({ ...index, tools: [...index.tools, one], said: { ...index.said, [NOTE]: said } }));
/* the page that asks */
await mkdir(join(site, 'work'));
await build({
  resolveExtensions: ['.ts', '.tsx', '.mjs', '.js', '.json'],
  entryPoints: ['test/support/tool-worker-page.ts'],
  bundle: true,
  format: 'esm',
  outfile: join(site, 'work', 'page.js'),
  logLevel: 'error',
});
await writeFile(
  join(site, 'work', 'index.html'),
  '<!doctype html><html><head><title>Work</title><script type="module" src="page.js"></script></head></html>',
);

const served = await serve(site);
const browser = await chromium.launch();
try {
  const context = await browser.newContext();
  /* what the browser fetched of the tool's work, whoever asked for it */
  const fetched = [];
  context.on('request', request => {
    if (request.url().endsWith(`${NOTE}worker.js`)) {
      fetched.push(request.url());
    }
  });
  const opened = async () => {
    const page = await context.newPage();
    page.on('pageerror', error => {
      console.log(`  ${error.message}`);
    });
    await page.goto(`${served.url}work/`);
    await page.waitForFunction(() => typeof globalThis.work === 'function');
    return page;
  };
  const work = (page, args) => page.evaluate(given => globalThis.work(given), args);

  const first = await opened();
  /* the service answers calls of the tool, and nothing was fetched of its work yet */
  const refusal = (await work(first, { text: 'x'.repeat(101) })).refused ?? '';
  assert(refusal.startsWith('Work beside the service'), `a refusal of its arguments, which said: ${refusal}`);
  equal(fetched.length, 0, "fetches of the tool's work before the first ask");
  equal(await work(first, { text: 'one' }), { text: 'ONE', asked: 1 }, 'the first answer');
  equal(fetched.length, 1, "fetches of the tool's work after the first ask");
  equal(await work(first, { text: 'two' }), { text: 'TWO', asked: 2 }, 'the second answer, of the same worker');
  equal(
    await work(first, { text: 'three', fails: true }),
    { refused: 'The work of test-note failed: three went wrong' },
    'work that fails',
  );
  equal(await work(first, { text: 'four' }), { text: 'FOUR', asked: 1 }, 'the answer of a new worker');

  /* the page that lent the worker closes in the middle of what another asked */
  const second = await opened();
  equal(await work(second, { text: 'five' }), { text: 'FIVE', asked: 2 }, 'the answer to another page');
  const waits = work(second, { text: 'six', waitMs: 2000 });
  await second.waitForTimeout(500);
  await first.close();
  equal(await waits, { text: 'SIX', asked: 1 }, 'the answer of the worker the other page lent');
  equal(fetched.length, 3, "fetches of the tool's work in all");
  /* the page lends a worker to other tools as well, as to the one that checks the example's component */
  const lent = second.workers().filter(worker => worker.url().endsWith(`${NOTE}worker.js`));
  equal(lent.length, 1, 'workers of the tool that the page that is left lends');
  console.log('ok   work beside the service in the online version, lent by a page');
} finally {
  await browser.close();
  await served.close();
  await rm(site, { recursive: true, force: true });
}
