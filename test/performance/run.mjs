/* Measures how Plicea answers while a person uses it: npm run performance, or
   node test/performance/run.mjs [<pages>] [--against <pages>] [--rounds <n>] [--slow <times>]
     [--walk alone|together]

   It serves built pages (dist/pages, npm run build), opens the online version in a browser and does what walk.mjs says,
   watched from outside (watcher.mjs): Plicea holds nothing of this. It writes to test/out/performance/:
   - report.md, the figures of every step, what is above what a person starts to notice, and the functions that held the
     page in the slow frames;
   - result.json, the same with the lowest and the highest round of every figure.

   --against measures the pages of another build too, one round of each in turn on the same computer, and says what
   became slower or faster: figures of two computers, or of two days, say nothing beside each other. --slow makes the
   page's own work so many times slower, as on a small laptop. --walk does only what one person does, or only what two do together.

   It is no check: a figure above its limit fails nothing. Only a step that could not be done does. Leave the computer
   alone while it runs. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { serve } from '../e2e/serve.mjs';
import { startRelay } from '../support/relay.mjs';
import { figuresOf, heldBy, report, together as roundsTogether } from './figures.mjs';
import { placesOf } from './places.mjs';
import { alone, together } from './walk.mjs';
import { begin, end, memory, shown, watch } from './watcher.mjs';

const OUT = 'test/out/performance';
const { values: given, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    against: { type: 'string' },
    rounds: { type: 'string', default: '3' },
    slow: { type: 'string', default: '1' },
    walk: { type: 'string' },
  },
});
const rounds = Number(given.rounds);
const slow = Number(given.slow);
if (!(Number.isInteger(rounds) && rounds > 0 && slow >= 1)) {
  throw new Error('--rounds takes a whole number from 1, and --slow a number from 1.');
}
if (![undefined, 'alone', 'together'].includes(given.walk)) {
  throw new Error('--walk takes alone or together.');
}
const builds = [positionals[0] ?? 'dist/pages', given.against]
  .filter(Boolean)
  .map(pages => ({ pages, root: resolve(pages), rounds: [], memory: [] }));
const failed = new Set();

/* one round of one build, in a browser of its own, so that nothing is kept from the round before */
async function round(build, last) {
  const site = await serve(build.root);
  const relay = await startRelay();
  /* the pages reach this computer alone (two of them find each other by a name in .local): what a server on the internet takes is no figure of Plicea */
  const browser = await chromium.launch({
    args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost, EXCLUDE *.local'],
  });
  const placeOf = placesOf(build.root, site.url);
  const steps = [];
  const pageOf = async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await watch(context);
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    if (slow > 1) {
      const session = await context.newCDPSession(page);
      await session.send('Emulation.setCPUThrottlingRate', { rate: slow });
    }
    return page;
  };
  const step = async (page, name, act, { shows, says, before, start } = {}) => {
    try {
      let wait;
      if (start) {
        /* the page that is measured is the one the step opens, which is watched from its first moment */
        const from = Date.now();
        await act(page);
        await page.waitForFunction(() => document.documentElement.classList.contains('drawn'));
        wait = Date.now() - from;
      } else {
        await before?.(page);
        await begin(page);
        const showing = shows ? shown(page, shows, says) : undefined;
        showing?.catch(() => undefined);
        await act(page);
        wait = await showing;
      }
      const seen = await end(page);
      if (!seen.changes) {
        throw new Error('the page did not change, so nothing was measured');
      }
      steps.push({ name, figures: figuresOf(seen, wait), held: heldBy(seen.long, placeOf) });
    } catch (error) {
      failed.add(name);
      console.log(`FAIL  ${name}: ${error.message.split('\n')[0]}`);
      if (process.env.SHOTS) {
        await page.screenshot({ path: `${process.env.SHOTS}/${name.replace(/\W+/g, '-')}.png` });
      }
    }
  };
  /* a walk that cannot go on leaves the figures it has */
  const walked = async (name, walk) => {
    if (given.walk && given.walk !== name) {
      return;
    }
    try {
      await walk();
    } catch (error) {
      failed.add(`the rest of ${name}`);
      console.log(`FAIL  the rest of ${name}: ${error.message}`);
    }
  };
  const address = `${site.url}ide/index.html?backend=browser`;
  try {
    await walked('alone', async () => {
      const page = await pageOf();
      /* what is held in memory hardly differs between rounds, and takes long to find out: only the last one asks */
      const remember = async (of, when) => build.memory.push({ when, ...(await memory(of)) });
      await alone(page, address, (name, act, more) => step(page, name, act, more), last ? remember : undefined);
      await page.context().close();
    });
    await walked('together', () => together(pageOf, address, relay, step));
  } finally {
    await browser.close();
    await relay.close();
    await site.close();
  }
  build.rounds.push(steps);
}

for (let at = 0; at < rounds; at++) {
  for (const build of builds) {
    const from = Date.now();
    await round(build, at === rounds - 1);
    console.log(`round ${at + 1} of ${build.pages}: ${Math.round((Date.now() - from) / 1000)} s`);
  }
}

const [measured, other] = builds.map(({ pages, rounds: all, memory: kept }) => ({
  pages,
  steps: roundsTogether(all),
  memory: kept,
}));
const about = `${measured.pages}${other ? ` beside ${other.pages}` : ''}, ${rounds} rounds, ${cpus().length} processors (${cpus()[0].model.trim()})${slow > 1 ? `, the page's work made ${slow} times slower` : ''}.`;
const written = report({ about, ...measured, against: other });
mkdirSync(OUT, { recursive: true });
writeFileSync(`${OUT}/report.md`, written);
writeFileSync(`${OUT}/result.json`, `${JSON.stringify({ about, measured, against: other }, undefined, 2)}\n`);
console.log(`\n${written}\nWritten to ${OUT}/.`);
if (failed.size) {
  console.log(`These steps could not be done: ${[...failed].join('; ')}`);
}
process.exit(failed.size ? 1 : 0);
