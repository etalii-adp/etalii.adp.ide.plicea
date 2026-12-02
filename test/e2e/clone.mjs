/* A clone of the Atlas example in a browser on the program (user stories 2 and 3; FR-003, FR-012, FR-014 to FR-016,
   SC-003, SC-006): node test/e2e/clone.mjs [name]. Every item of the showcase is there under its name, kind and icon,
   a document opens as text and a level as its canvas, nothing in the clone is touched by looking at it, and what is
   changed in a terminal shows without a reload, also after the program was stopped and started again. */
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { expand, row } from './page.mjs';
import {
  assert,
  cloneOfExample,
  equal,
  inIde,
  moments,
  newPage,
  onPage,
  ready,
  runner,
  startProgram,
} from './program.mjs';
import { serve } from './serve.mjs';
import { kindsOf, openEveryRow, rowsOf, settled } from './tree.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);
const site = await serve(resolve('dist'));

/* What a real workspace does not show of the showcase: an element that is kept inside the file of its model is none
   of the files', and what a link brings is read from where it leads with step 8. Until then a link is an item of its
   own kind, under its own name and with the branch or tag it follows. */
const INSIDE = ['Entity type'];
const LINK = 'Link';
/* within how long a change in a terminal shows (SC-006) */
const SOON = 2000;

/* an item as it is compared: how deep it is, its name, its kind, and its icon in its colour */
const line = (item, kind) => `${item.depth} ${item.name} | ${kind} | ${item.colour} ${item.icon}`;

/* a program of its own with a clone of the example open in the IDE */
async function atlas(another, errors, person = {}) {
  const program = await startProgram();
  const clone = await cloneOfExample(program.home, 'atlas-platform');
  const page = await newPage(await another(), errors);
  await inIde(page, program, clone.folder, person);
  return { program, clone, page };
}
const text = (clone, path) => readFile(join(clone.folder, path), 'utf8');
const put = (clone, path, content) => writeFile(join(clone.folder, path), content);
/* waits for something a change in a terminal brings, and says how long it took */
async function shows(what, wait) {
  const started = Date.now();
  await wait();
  const took = Date.now() - started;
  assert(took <= SOON, `${what} showed after ${took} ms, later than ${SOON} ms.`);
  return took;
}

await test('every item of the showcase is in a clone under its name, kind and icon', async ({ another, errors }) => {
  const { program, page } = await atlas(another, errors);
  try {
    await openEveryRow(page);
    const real = await rowsOf(page);
    const realKinds = await kindsOf(page, real);

    const showcase = await newPage(await another(), errors);
    await showcase.goto(site.url + 'ide/index.html?backend=browser');
    await showcase.waitForFunction(() => document.documentElement.classList.contains('ready'));
    await openEveryRow(showcase);
    const shown = await rowsOf(showcase);
    const shownKinds = await kindsOf(showcase, shown);

    /* the showcase as a real workspace has it: without what is kept inside a file, and with a link as itself */
    const expected = [];
    let underLink = Infinity;
    shown.forEach((item, at) => {
      if (item.depth <= underLink) underLink = Infinity;
      if (underLink < Infinity || INSIDE.includes(shownKinds[at])) return;
      if (item.link) underLink = item.depth;
      expected.push(item.link ? `${item.depth} ${item.name} | ${LINK} | ${item.link}` : line(item, shownKinds[at]));
    });
    const found = real.map((item, at) =>
      item.link ? `${item.depth} ${item.name} | ${realKinds[at]} | ${item.link}` : line(item, realKinds[at]),
    );
    assert(expected.length > 100, `The showcase shows ${expected.length} items, which is not all of it.`);
    assert(
      shown.some(item => item.link) && shownKinds.some(kind => INSIDE.includes(kind)),
      'The showcase lost its links or its entities, and this test with them.',
    );
    const missing = expected.filter(one => !found.includes(one));
    const more = found.filter(one => !expected.includes(one));
    assert(
      !missing.length && !more.length,
      `The clone lacks ${JSON.stringify(missing)} and has ${JSON.stringify(more)} beside the showcase.`,
    );
    equal(found, expected, 'the order of the items');
  } finally {
    await program.stop();
  }
});

await test('a document opens as text and a level as its canvas, and nothing in the clone is touched', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await atlas(another, errors);
  try {
    const before = await moments(clone.folder);
    /* the project opens as the canvas of its root, with its levels as cards */
    await page.locator('#doc .card').first().waitFor();
    const cards = await page.locator('#doc .card .ct, #doc .card b').allTextContents();
    assert(
      cards.join(' ').includes('Ingestion') && cards.join(' ').includes('Documentation'),
      `The canvas of the project shows ${JSON.stringify(cards)}.`,
    );

    /* a document is the text of its file */
    await expand(page, 'Atlas Platform');
    await expand(page, 'Documentation');
    await row(page, 'Onboarding guide').click();
    await page.locator('#doc .code').waitFor();
    const written = await text(clone, 'documentation/onboarding-guide.md');
    equal(
      (await page.locator('#doc .code > div').allTextContents()).join('\n'),
      written.replace(/\n$/, '\n').split('\n').join('\n'),
      'the text of the document',
    );

    /* a level opens as its canvas, with what it holds */
    await row(page, 'Documentation').click();
    await page.locator('#doc .card').first().waitFor();
    assert(
      (await page.locator('#doc .card', { hasText: 'Runbooks' }).count()) === 1,
      'The canvas of a level does not show the levels in it.',
    );

    /* an element that is kept as the files of a folder shows those files, and each opens as text */
    await expand(page, 'Ingestion');
    await expand(page, 'Pipelines');
    await row(page, 'Customer sync').click();
    await page.locator('#doc table.grid').waitFor();
    equal(
      (await page.locator('#doc table.grid tbody tr td:first-child').allTextContents()).map(name => name.trim()).sort(),
      ['.adp', 'mapping.yaml', 'pipeline.did', 'transform.sql'],
      'the files of a pipeline',
    );
    await page.locator('#doc table.grid tr', { hasText: 'transform.sql' }).click();
    await page.locator('#doc .code').waitFor();
    equal(
      (await page.locator('#doc .code > div').allTextContents()).join('\n'),
      await text(clone, 'ingestion/pipelines/customer-sync/transform.sql'),
      'the text of a file of a pipeline',
    );

    await openEveryRow(page);
    equal(clone.git('status', '--porcelain', '--ignored'), '', 'what git says changed after looking at everything');
    equal(await moments(clone.folder), before, 'when each file was last changed');
  } finally {
    await program.stop();
  }
});

await test('the theme is chosen in the title bar, and is kept for the person and not in the clone', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await atlas(another, errors);
  try {
    await page.locator('#w-gear').click();
    await page.locator('body > .menu > .mi', { hasText: 'Dark' }).click();
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
    await page.reload();
    await onPage(page, 'ide');
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
    await row(page, 'Atlas Platform').waitFor();
    equal(clone.git('status', '--porcelain', '--ignored'), '', 'what git says changed after a theme was chosen');
  } finally {
    await program.stop();
  }
});

await test('what is changed in a terminal shows without a reload, also after the program was stopped and started again', async ({
  another,
  errors,
}) => {
  /* a sign-in that is kept on this computer is there when the program is started again */
  let { program, clone, page } = await atlas(another, errors, { keep: true });
  try {
    await expand(page, 'Atlas Platform');
    await expand(page, 'Documentation');
    await row(page, 'Onboarding guide').click();
    await page.locator('#doc .code').waitFor();
    const took = { made: [], renamed: [], changed: [], deleted: [] };
    const settings = await text(clone, 'documentation/.adp');
    const entry = (file, name) =>
      `  - { id: fromaterminal0000000000001, file: ${file}, name: "${name}", kind: adp/document-markdown@0.0.1 }\n`;
    const entered = (file, name) => settings.replace('children:\n', 'children:\n' + entry(file, name));
    assert(entered('a.md', 'A') !== settings, 'The settings of the level are not written as this test expects.');
    const was = await text(clone, 'documentation/onboarding-guide.md');

    /* a file made, renamed, changed and deleted outside the IDE, ten times each (SC-006) */
    for (let round = 1; round <= 10; round++) {
      await put(clone, 'documentation/from-a-terminal.md', '# From a terminal\n');
      await put(clone, 'documentation/.adp', entered('from-a-terminal.md', `Made ${round}`));
      took.made.push(await shows('A file that was made', () => row(page, `Made ${round}`).waitFor()));

      await rename(
        join(clone.folder, 'documentation/from-a-terminal.md'),
        join(clone.folder, 'documentation/renamed.md'),
      );
      await put(clone, 'documentation/.adp', entered('renamed.md', `Renamed ${round}`));
      took.renamed.push(await shows('A file that was renamed', () => row(page, `Renamed ${round}`).waitFor()));

      /* the text of the document that is open */
      await put(clone, 'documentation/onboarding-guide.md', `# Onboarding\n\nTyped in a terminal, ${round}.\n`);
      took.changed.push(
        await shows('A change of the open document', () =>
          page.locator('#doc .code', { hasText: `Typed in a terminal, ${round}.` }).waitFor(),
        ),
      );

      await put(clone, 'documentation/.adp', settings);
      await rm(join(clone.folder, 'documentation/renamed.md'));
      took.deleted.push(
        await shows('A file that was deleted', () => row(page, `Renamed ${round}`).waitFor({ state: 'detached' })),
      );
    }
    /* what git does in a terminal is a change like any other */
    clone.git('checkout', '--quiet', '--', 'documentation/onboarding-guide.md');
    await shows('A file that git put back', () =>
      page.locator('#doc .code', { hasText: was.split('\n')[0] }).waitFor(),
    );
    equal(clone.git('status', '--porcelain'), '', 'what git says changed after everything was put back');
    console.log(
      '      in a terminal, ms until it showed: ' +
        Object.entries(took)
          .map(([what, all]) => `${what} ${Math.min(...all)} to ${Math.max(...all)}`)
          .join(', '),
    );

    /* the program is stopped: the page says so, and keeps what it shows */
    const { home, port } = program;
    await program.stop();
    await page.locator('#status', { hasText: 'Storage offline' }).waitFor({ timeout: 15000 });
    assert(
      (await row(page, 'Onboarding guide').count()) === 1,
      'The page lost what it showed when the program stopped.',
    );
    /* started again, it goes on: the page finds it by itself, and a change in a terminal shows as before */
    program = await startProgram({ home, args: ['--port', String(port)] });
    await page.locator('#status', { hasText: 'Storage offline' }).waitFor({ state: 'detached', timeout: 15000 });
    await put(clone, 'documentation/from-a-terminal.md', '# From a terminal\n');
    await put(clone, 'documentation/.adp', entered('from-a-terminal.md', 'From a terminal'));
    await row(page, 'From a terminal').waitFor({ timeout: 15000 });
    assert(page.url().includes('/ide/'), 'The page left the IDE when the program came back.');
  } finally {
    await program.stop();
  }
});

await test('no page on the program says of itself that it is a mockup', async ({ another, errors }) => {
  const program = await startProgram();
  try {
    const clone = await cloneOfExample(program.home, 'atlas-platform');
    const page = await newPage(await another(), errors);
    /* everything a page is made of: what it shows once it has drawn, and every script and style it loaded */
    const loaded = [];
    page.on('response', response => {
      const type = response.headers()['content-type'] ?? '';
      if (/javascript|css|html|json/.test(type))
        loaded.push(
          response.text().then(
            body => [response.url(), body],
            () => null,
          ),
        );
    });
    const WORDS = /mock-?up|example data/i;
    const seen = [];
    const look = async name => {
      await settled(page);
      seen.push([`what the ${name} page shows`, await page.evaluate(() => document.documentElement.outerHTML)]);
    };
    await inIde(page, program, clone.folder);
    await page.locator('#doc .card').first().waitFor();
    await look('IDE');
    for (const window of ['problems', 'agent', 'git', 'explorer']) {
      const stripe = page.locator(`[data-tw="${window}"]`).first();
      if (await stripe.count()) await stripe.click();
      await look(`IDE, with its ${window},`);
    }
    for (const name of ['projects', 'wizard', 'login', '']) {
      await page.goto(program.url + (name ? name + '/' : ''));
      await ready(page);
      await look(name || 'start');
    }
    seen.push(...(await Promise.all(loaded)).filter(Boolean));
    assert(seen.length > 12, `Only ${seen.length} pages and files were looked at.`);
    for (const [what, body] of seen) {
      const found = WORDS.exec(body);
      assert(
        !found,
        `${what} holds "${found?.[0]}": …${body.slice(Math.max(0, (found?.index ?? 0) - 60), (found?.index ?? 0) + 60)}…`,
      );
    }
  } finally {
    await program.stop();
  }
});

await browser.close();
await site.close();
process.exit(done('tests of a clone in a browser'));
