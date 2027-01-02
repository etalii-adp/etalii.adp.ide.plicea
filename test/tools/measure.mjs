/* Measures what etalii.adp spec 109 holds a change to (SC-007): how long the build, the unit tests and the tests in a
   browser take, and how many bytes the IDE page loads before it shows.

     node test/tools/measure.mjs [--out <file>] [--only check|unit|browser|bytes]

   It writes the measures as JSON, with the computer's name and the commit that was measured, to the file that is named
   or to what it says. A measure is of one computer: compare two files of the same one. The times are of one run each,
   so a difference of a few percent between two files says nothing. */
import { execFileSync, spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { cpus, hostname, platform, release } from 'node:os';
import { resolve } from 'node:path';

const given = process.argv.slice(2);
const named = name => (given.includes(name) ? given[given.indexOf(name) + 1] : undefined);
const out = named('--out');
const only = named('--only');
const npm = platform() === 'win32' ? 'npm.cmd' : 'npm';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

/* runs a command and answers how many seconds it took; a command that fails is said to have failed, and timed anyway */
function timed(command, args) {
  const began = Date.now();
  const ran = spawnSync(command, args, { stdio: ['ignore', 'ignore', 'inherit'], shell: platform() === 'win32' });
  return { seconds: Math.round((Date.now() - began) / 100) / 10, passed: ran.status === 0 };
}

/* the bytes of every answer the IDE page was given until it shows, on the storage in the page */
async function bytesOfIdePage() {
  const { chromium } = await import('playwright');
  const { serve } = await import('../e2e/serve.mjs');
  const site = await serve(resolve('dist/pages'));
  const browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    const sizes = [];
    page.on('response', response => {
      if (!response.url().startsWith(site.url)) {
        return;
      }
      sizes.push(
        response
          .body()
          .then(body => ({ path: response.url().slice(site.url.length), bytes: body.length }))
          .catch(() => undefined),
      );
    });
    await page.goto(site.url + 'ide/index.html?backend=browser');
    await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
    const loaded = (await Promise.all(sizes)).filter(Boolean);
    return { bytes: loaded.reduce((sum, one) => sum + one.bytes, 0), files: loaded.length };
  } finally {
    await browser.close();
    await site.close();
  }
}

const measures = {
  machine: hostname(),
  system: `${platform()} ${release()}`,
  processors: cpus().length,
  node: process.version,
  commit: git('rev-parse', 'HEAD'),
  describes: git('describe', '--tags', '--always', '--dirty'),
  at: new Date().toISOString(),
};
const wanted = name => !only || only === name;
if (wanted('check')) {
  measures.check = timed(npm, ['run', 'check']);
}
if (wanted('unit')) {
  measures.unit = timed('node', ['test/unit/run.mjs']);
}
if (wanted('browser')) {
  measures.browser = {
    merge: timed(npm, ['run', 'test:merge']),
    program: timed('node', ['test/part.mjs', 'program 1', 'program 2', 'program 3']),
    pages: timed('node', ['test/part.mjs', 'pages 1', 'pages 2', 'pages 3', 'pages 4']),
  };
}
if (wanted('bytes')) {
  measures.idePage = await bytesOfIdePage();
}

const text = JSON.stringify(measures, null, 2) + '\n';
if (out) {
  writeFileSync(out, text);
} else {
  process.stdout.write(text);
}
