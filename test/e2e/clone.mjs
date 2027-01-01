/* A clone of the Atlas example in a browser on the program (user stories 2 and 3; FR-003, FR-006, FR-012, FR-014 to
   FR-016, SC-003, SC-006): node test/e2e/clone.mjs [name]. Every item of the online version is there under its name, kind
   and icon, a document opens as text and a level as its canvas, nothing in the clone is touched by looking at it, and
   what is changed in a terminal shows without a reload, also after the program was stopped and started again. And a
   repository is cloned from the project overview, with a branch, a tag and a root folder, as git in a terminal then
   says it is. */
import '../git-settings.mjs';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chmod, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { delimiter, dirname, join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { asText, expand, pageDrawn, row, shownText } from './page.mjs';
import {
  assert,
  cloneOfExample,
  createAccount,
  equal,
  gitIn,
  inIde,
  makeClone,
  moments,
  newHome,
  newPage,
  newPassword,
  onPage,
  open,
  projectNames,
  ready,
  runner,
  startProgram,
} from './program.mjs';
import { serve } from './serve.mjs';
import { kindsOf, openEveryRow, rowsOf, settled } from './tree.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);
const site = await serve(resolve('dist/pages'));

/* What a real workspace does not show of the online version: an element that is kept inside the file of its model is none
   of the files'. And this clone is of the project's folder alone, without the components its links lead to, so each
   link shows as a link, under its own name and with the branch it follows, with nothing under it (links.mjs has the
   example with its components). The map follows no branch, so online its row says of no link: it is told by its name. */
const INSIDE = ['Entity type'];
const LINK = 'Link';
const FOLLOWS_NOTHING = ['Live outage map'];
/* within how long a change in a terminal shows (SC-006) */
const SOON = 2000;

/* an item as it is compared: how deep it is, its name, its kind, and its icon in its color */
const line = (item, kind) => `${item.depth} ${item.name} | ${kind} | ${item.color} ${item.icon}`;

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

await test('every item of the online version is in a clone under its name, kind and icon', async ({
  another,
  errors,
}) => {
  const { program, page } = await atlas(another, errors);
  try {
    await openEveryRow(page);
    const real = await rowsOf(page);
    const realKinds = await kindsOf(page, real);

    const inBrowser = await newPage(await another(), errors);
    await inBrowser.goto(site.url + 'ide/index.html?backend=browser');
    await pageDrawn(inBrowser);
    await openEveryRow(inBrowser);
    const shown = await rowsOf(inBrowser);
    const shownKinds = await kindsOf(inBrowser, shown);

    /* the online version as a real workspace has it: without what is kept inside a file, and with a link as itself */
    const expected = [];
    let underLink = Infinity;
    const asLink = item => `${item.depth} ${item.name} | ${LINK} | ${item.link}`;
    shown.forEach((item, at) => {
      if (item.depth <= underLink) {
        underLink = Infinity;
      }
      if (underLink < Infinity || INSIDE.includes(shownKinds[at])) {
        return;
      }
      const link = item.link || FOLLOWS_NOTHING.includes(item.name);
      if (link) {
        underLink = item.depth;
      }
      expected.push(link ? asLink(item) : line(item, shownKinds[at]));
    });
    const found = real.map((item, at) => (realKinds[at] === LINK ? asLink(item) : line(item, realKinds[at])));
    assert(expected.length > 100, `The online version shows ${expected.length} items, which is not all of it.`);
    /* the online version is the program on the examples (etalii.adp spec 109): it shows no item kept inside a file either */
    assert(
      shown.some(item => item.link),
      'The online version lost its links, and this test with them.',
    );
    const missing = expected.filter(one => !found.includes(one));
    const more = found.filter(one => !expected.includes(one));
    assert(
      !missing.length && !more.length,
      `The clone lacks ${JSON.stringify(missing)} and has ${JSON.stringify(more)} beside the online version.`,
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
    await asText(page);
    await page.locator('#doc .code').waitFor();
    const written = await text(clone, 'documentation/onboarding-guide.md');
    equal(await shownText(page), written.replace(/\n$/, '\n').split('\n').join('\n'), 'the text of the document');

    /* a level opens as its canvas, with what it holds */
    await row(page, 'Documentation').click();
    await page.locator('#doc .card').first().waitFor();
    assert(
      (await page.locator('#doc .card', { hasText: 'Runbooks' }).count()) === 1,
      'The canvas of a level does not show the levels in it.',
    );

    /* a pipeline is drawn from its pipeline.did, and its text is the other way it shows in */
    await expand(page, 'Ingestion');
    await expand(page, 'Pipelines');
    await row(page, 'Customer sync').click();
    await page.locator('#doc .dn').first().waitFor();
    equal(
      await page.locator('#dm button').evaluateAll(list => list.map(button => button.dataset.dm).join()),
      'text,diagram',
      'the ways a pipeline shows in',
    );
    equal(
      (await page.locator('#doc .dn .fw-name').allTextContents()).length,
      JSON.parse(await text(clone, 'ingestion/pipelines/customer-sync/pipeline.did')).nodes.length,
      'the steps of a pipeline, as its pipeline.did has them',
    );
    await page.locator('#dm [data-dm="text"]').click();
    await page.locator('#doc .code').waitFor();
    equal(
      await shownText(page),
      await text(clone, 'ingestion/pipelines/customer-sync/pipeline.did'),
      'the text of a pipeline',
    );
    /* its text can be typed in as well */
    await page.locator('#doc textarea.typed').waitFor();

    /* a test suite is shown by its tool from its first file, as a pipeline is */
    await expand(page, 'Quality');
    await expand(page, 'Test suites');
    await row(page, 'Pipeline regression').click();
    await page.locator('#doc .ld-rows input').first().waitFor();
    equal(
      await page.locator('#doc .ld-rows input').first().inputValue(),
      'Happy path',
      'the first case of a test suite',
    );
    equal(
      (await page.locator('#doc').innerText()).includes('cases.jsonl'),
      false,
      'a test suite shows the files of its folder and not its cases',
    );

    /* a report is drawn from its own file and the one beside it, and its text is the file as it is */
    await expand(page, 'Data analysis');
    await expand(page, 'Views');
    await row(page, 'Data quality monitor').click();
    await page.locator('#doc .rp-chart', { hasText: 'Failed checks by source' }).waitFor();
    /* the rows are in a file of their own, which is read after the report: its chart shows without them first */
    await page.locator('#doc .rp-chart', { hasText: 'Smart meters' }).first().waitFor();
    equal(
      await page.locator('#doc .rp-chart', { hasText: 'Smart meters' }).count(),
      1,
      'the charts that show the rows of failed-checks.csv',
    );
    await page.locator('#dm [data-dm="text"]').click();
    await page.locator('#doc .code').waitFor();
    equal(
      await shownText(page),
      await text(clone, 'data-analysis/views/data-quality-monitor.jrxml'),
      'the text of a report',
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
  const begun = await atlas(another, errors, { keep: true });
  const { clone, page } = begun;
  let { program } = begun;
  try {
    await expand(page, 'Atlas Platform');
    await expand(page, 'Documentation');
    await row(page, 'Onboarding guide').click();
    await asText(page);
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
          page
            .locator('#doc .code', { hasText: `Typed in a terminal, ${round}.` })
            .waitFor()
            .catch(async () => {
              /* it failed twice on GitHub's runners and never elsewhere: what each side holds says which one missed it */
              const [shown, held] = [await shownText(page), await text(clone, 'documentation/onboarding-guide.md')];
              throw new Error(
                `Round ${round}: the page shows ${JSON.stringify(shown)}, the file holds ${JSON.stringify(held)}.`,
              );
            }),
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
      if (/javascript|css|html|json/.test(type)) {
        loaded.push(
          response.text().then(
            body => [response.url(), body],
            () => null,
          ),
        );
      }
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
      if (await stripe.count()) {
        await stripe.click();
      }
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

/* ---- a repository cloned from the project overview (FR-006) ----------------------------------------------------- */

/* somebody who made an account on a program of their own, on the project overview */
async function overview(another, errors, start = {}) {
  const program = await startProgram(start);
  const page = await newPage(await another(), errors);
  await open(page, program, 'login/');
  await onPage(page, 'login');
  await createAccount(page, {
    name: 'Dana Lee',
    email: 'dana@example.test',
    password: newPassword(),
    code: program.startCode,
  });
  await onPage(page, 'projects');
  return { program, page };
}
/* what "Clone Repository" shows: its fields, what it says, and its buttons */
const asked = page =>
  page.evaluate(() => {
    const dialog = document.querySelector('#cl');
    if (!dialog) {
      return null;
    }
    const field = id => dialog.querySelector(id);
    const shown = id => (field(id).hidden ? '' : field(id).textContent.trim());
    return {
      directory: field('#cl-folder').placeholder,
      off: ['#cl-url', '#cl-folder', '#cl-ref', '#cl-root'].filter(id => field(id).disabled).length,
      no: shown('#cl-no'),
      busy: !!shown('#cl-busy'),
      buttons: [...dialog.querySelectorAll('.acts .btn')].map(
        one => one.textContent.trim() + (one.disabled ? ' (off)' : ''),
      ),
    };
  });
/* fills what is given of the dialog and asks for the clone */
async function clone(page, { url, directory = '', ref = '', root = '' }) {
  if (!(await page.locator('#cl').count())) {
    await page.click('button:text-is("Clone Repository")');
  }
  await page.fill('#cl-url', url);
  await page.fill('#cl-folder', directory);
  await page.fill('#cl-ref', ref);
  await page.fill('#cl-root', root);
  await page.click('#cl-ok');
}
const refusal = async page => {
  await page.locator('#cl-no:not([hidden])').waitFor();
  return (await asked(page)).no;
};
/* the rows of the project overview: the name, where it is, and the branch or tag */
const listed = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('#pj-list .pj-row')].map(row =>
      [row.querySelector('b'), row.querySelector('small.mono'), [...row.querySelectorAll('.pj-m .chip')].at(-1)]
        .map(one => one?.textContent.trim() ?? '')
        .join(' | '),
    ),
  );

/* the workspace a person starts with, in the data folder the program was set up on (spec 101, FR-016) */
const firstWorkspace = (program, person = 'dana-lee') => join(program.data, 'data', 'users', person, 'default');

await test('a repository is cloned from the project overview: what is refused is said in the dialog, a branch is checked out and its project opens, and a tag with a root folder names a project in a repository that holds more', async ({
  another,
  errors,
}) => {
  const { program, page } = await overview(another, errors);
  try {
    /* what somebody else has: the Atlas example with a branch that has a commit more, and a repository with a project
       in a folder of it, with a tag at its first commit */
    const atlas = await cloneOfExample(join(program.home, 'remote'), 'atlas-platform');
    atlas.git('switch', '--quiet', '-c', 'features/guide');
    await writeFile(join(atlas.folder, 'documentation', 'onboarding-guide.md'), '# Onboarding\n\nOn a branch.\n');
    atlas.git('commit', '--quiet', '-am', 'The guide on a branch');
    atlas.git('switch', '--quiet', 'main');
    const two = await makeClone(join(program.home, 'remote'), 'two');
    two.git('tag', 'v1.0');
    await writeFile(join(two.inner, 'later.md'), '# Later\n');
    two.git('add', '.');
    two.git('commit', '--quiet', '-m', 'After the tag');

    /* the dialog: nothing to clone until an address is typed, and the folder it would be cloned into, which is one
       in the person's workspace: there is no folder to type */
    const home = firstWorkspace(program);
    await page.click('button:text-is("Clone Repository")');
    equal(
      await asked(page),
      { directory: join(home, '…'), off: 0, no: '', busy: false, buttons: ['Cancel', 'Clone (off)'] },
      'the dialog as it opens',
    );
    equal(await page.locator('.toast').count(), 0, 'messages beside the dialog');
    await page.fill('#cl-url', 'https://git.example.com/team/web-shop.git');
    equal(
      await asked(page),
      { directory: join(home, 'web-shop'), off: 0, no: '', busy: false, buttons: ['Cancel', 'Clone'] },
      'the dialog with an address',
    );

    /* what is refused is said in the dialog, which stays: an address that is none, one with a password in it, and
       what git says of a repository that is not there */
    await clone(page, { url: 'ext::sh -c "touch made"' });
    equal(
      await refusal(page),
      'That is not an address a repository is cloned from.',
      'a transport that runs a command',
    );
    await clone(page, { url: `https://dana:${newPassword()}@127.0.0.1:9/shop.git` });
    equal(
      await refusal(page),
      'An address with a password or a token in it is not taken here. Leave it out: git asks its credential helper, as in a terminal.',
      'an address with a password',
    );
    await clone(page, { url: join(program.home, 'remote', 'nowhere') });
    const nowhere = await refusal(page);
    assert(
      /nowhere' (?:does not exist|does not appear to be a git repository)/.test(nowhere),
      `Of a repository that is not there the dialog says: ${nowhere}`,
    );
    equal((await asked(page)).buttons, ['Cancel', 'Clone'], 'the buttons after a refusal');
    equal(await projectNames(page), [], 'the list after three refusals');

    /* a branch of the repository, into the folder the dialog names: its project opens in the IDE */
    await clone(page, { url: atlas.folder, ref: 'features/guide' });
    await onPage(page, 'ide');
    await page.locator('#w-branch', { hasText: 'features/guide' }).waitFor();
    await row(page, 'Atlas Platform').waitFor();
    const cloned = join(home, 'atlas-platform');
    const terminal = gitIn(cloned);
    assert(existsSync(join(home, 'atlas-platform.adp')), 'the clone has no repository file in its workspace');
    equal(terminal('remote', 'get-url', 'origin').trim(), atlas.folder, 'where the clone says it is from');
    equal(terminal('rev-parse', 'HEAD'), atlas.git('rev-parse', 'features/guide'), 'the commit that is checked out');
    equal(
      terminal('status', '--porcelain=v2', '--branch')
        .split('\n')
        .filter(line => /branch\.(head|upstream)/.test(line)),
      ['# branch.head features/guide', '# branch.upstream origin/features/guide'],
      'what git status says of the clone',
    );
    equal(terminal('status', '--porcelain', '--untracked-files=all'), '', 'what is changed in the clone');

    /* it is in the list; a second clone into its folder is refused, and Cancel leaves the dialog */
    await page.goto(program.url + 'projects/');
    await onPage(page, 'projects');
    equal(await listed(page), [`Atlas Platform | ${cloned} | features/guide`], 'the list after a clone');
    await clone(page, { url: atlas.folder, directory: cloned });
    equal(
      await refusal(page),
      `${cloned} is not empty. A repository is cloned into an empty folder.`,
      'a clone into a folder that holds one',
    );

    /* a tag, and a root folder that holds no project: the clone stays, which is said */
    const shop = join(program.home, 'work', 'shop');
    await clone(page, { url: two.folder, directory: '~/work/shop', ref: 'v1.0', root: 'examples' });
    equal(
      await refusal(page),
      `The repository is cloned into ${shop}, and ${join(shop, 'examples')} holds no project: it has no .adp file. "Open" enters a project of that folder by its root folder.`,
      'a root folder that holds no project',
    );
    await page.click('#cl-cancel');
    await page.locator('#cl').waitFor({ state: 'detached' });
    equal(await projectNames(page), ['Atlas Platform'], 'the list after a clone with no project');

    /* a tag and the root folder of a project in a repository that holds another: that project opens, at the tag */
    const second = join(program.home, 'work', 'second');
    await clone(page, { url: two.folder, directory: second, ref: 'v1.0', root: 'examples/charging' });
    await onPage(page, 'ide');
    await page.locator('#w-branch', { hasText: 'v1.0' }).waitFor();
    await row(page, 'Charging Plan').waitFor();
    equal(gitIn(second)('rev-parse', 'HEAD'), two.git('rev-parse', 'v1.0'), 'the commit of the tag');
    equal(gitIn(second)('rev-parse', '--abbrev-ref', 'HEAD').trim(), 'HEAD', 'no branch is checked out at a tag');
    await page.goto(program.url + 'projects/');
    await onPage(page, 'projects');
    equal(
      await listed(page),
      [`Atlas Platform | ${cloned} | features/guide`, `Charging Plan | ${join(second, 'examples', 'charging')} | v1.0`],
      'the list after two clones',
    );
    /* the one in the workspace is under its header, and the one in a folder of the person's own choosing under one
       for the folders outside every workspace */
    equal(
      await page.evaluate(() =>
        [...document.querySelectorAll('#pj-list section')].map(
          section =>
            section.querySelector('.pj-ws b').textContent + ': ' + section.querySelector('.pj-row b').textContent,
        ),
      ),
      ['Default: Atlas Platform', 'Other folders: Charging Plan'],
      'what each project is under',
    );
  } finally {
    await program.stop();
  }
});

await test('a workspace is made from the project overview and a repository is cloned into it, with its repository file; it is renamed, and deleted with what it holds', async ({
  another,
  errors,
}) => {
  const { program, page } = await overview(another, errors);
  try {
    const from = await makeClone(join(program.home, 'remote'), 'web-shop');
    const home = firstWorkspace(program);
    const headers = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('#pj-list section')].map(section =>
          [
            section.querySelector('.pj-ws b').textContent,
            section.querySelector('.pj-ws small').textContent,
            section.querySelectorAll('.pj-row').length,
          ].join(' | '),
        ),
      );
    const choose = async (workspace, entry) => {
      await page.locator(`.pj-ws-more[aria-label="Workspace ${workspace}"]`).click();
      await page.locator('.mi', { hasText: entry }).click();
    };
    equal(await headers(), [`Default | ${home} | 0`], 'the workspace a person starts with');

    await choose('Default', 'New Workspace');
    await page.fill('#ws-name', 'Client work');
    await page.click('.dlg .btn.pri');
    await page.locator('.pj-ws b', { hasText: 'Client work' }).waitFor();
    const client = join(dirname(home), 'client-work');
    equal(await headers(), [`Default | ${home} | 0`, `Client work | ${client} | 0`], 'the workspaces after one more');
    assert(existsSync(join(client, '.adp')), 'the new workspace has no folder with its .adp');

    /* with two workspaces the dialog asks which, and offers a folder in the one that is chosen */
    await page.click('button:text-is("Clone Repository")');
    await page.fill('#cl-url', from.folder);
    equal((await asked(page)).directory, join(home, 'web-shop'), 'the folder in the first workspace');
    await page.selectOption('#cl-ws', { label: 'Client work' });
    equal((await asked(page)).directory, join(client, 'web-shop'), 'the folder in the workspace that was chosen');
    await page.click('#cl-ok');
    await onPage(page, 'ide');
    await row(page, 'Web Shop').waitFor();
    equal(
      gitIn(join(client, 'web-shop'))('rev-parse', 'HEAD'),
      from.git('rev-parse', 'HEAD'),
      'the commit of the clone',
    );
    assert(existsSync(join(client, 'web-shop.adp')), 'the clone has no repository file in its workspace');
    assert(!existsSync(join(home, 'web-shop')), 'the clone is in the first workspace as well');

    /* renamed, its folder stays where it is, and what is cloned into it with it */
    await page.goto(program.url + 'projects/');
    await onPage(page, 'projects');
    await choose('Client work', 'Rename');
    await page.fill('#ws-name', 'Clients');
    await page.click('.dlg .btn.pri');
    await page.locator('.pj-ws b', { hasText: 'Clients' }).waitFor();
    equal(await headers(), [`Default | ${home} | 0`, `Clients | ${client} | 1`], 'the workspaces after the rename');

    /* deleted, it says what goes with it, and that is gone: the folder, the clone, and the project in the list */
    await choose('Clients', 'Delete');
    equal(
      await page.locator('#ws-goes').textContent(),
      'Clients holds 1 repository. It is deleted with it, files and all.',
      'what the dialog says is deleted',
    );
    await page.click('.dlg .btn.pri');
    await page.locator('.pj-ws b', { hasText: 'Clients' }).waitFor({ state: 'detached' });
    equal(await headers(), [`Default | ${home} | 0`], 'the workspaces after the delete');
    equal(await projectNames(page), [], 'the list after the delete');
    assert(!existsSync(client), 'the folder of the workspace that was deleted is there');
    /* the last one stays */
    await page.locator('.pj-ws-more').click();
    equal(
      await page.locator('.mi.dis', { hasText: 'Delete' }).count(),
      1,
      'Delete of the only workspace, switched off',
    );
  } finally {
    await program.stop();
  }
});

await test('while git clones the dialog says so and can be closed: the clone goes on, and a message offers to open the project', async ({
  another,
  errors,
}) => {
  /* a git that takes its time over a clone, as one over a network does: the program finds it before the real one */
  if (process.platform === 'win32') {
    console.log('      (not on Windows: the slow git of this test is a shell script)');
    return;
  }
  const real = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  const home = await newHome();
  const slow = join(home, 'slow');
  await mkdir(slow);
  await writeFile(join(slow, 'git'), `#!/bin/sh\ncase " $* " in *" clone "*) sleep 2;; esac\nexec "${real}" "$@"\n`);
  await chmod(join(slow, 'git'), 0o755);
  const { program, page } = await overview(another, errors, {
    home,
    env: { PATH: slow + delimiter + process.env.PATH },
  });
  try {
    const from = await makeClone(join(program.home, 'remote'), 'web-shop');
    /* a clone git refuses after the dialog was closed is said above the list, with git's words */
    await clone(page, { url: join(program.home, 'remote', 'nowhere') });
    await page.locator('#cl-busy:not([hidden])').waitFor();
    await page.click('#cl-cancel');
    await page
      .locator('#pj-no', {
        hasText: /nowhere' (?:does not exist|does not appear to be a git repository)/,
      })
      .waitFor({ state: 'attached' });
    equal(await projectNames(page), [], 'the list after a clone git refused');

    await clone(page, { url: from.folder });
    await page.locator('#cl-busy:not([hidden])').waitFor();
    equal(
      await asked(page),
      {
        directory: join(firstWorkspace(program), 'web-shop'),
        off: 4,
        no: '',
        busy: true,
        buttons: ['Close', 'Cloning… (off)'],
      },
      'the dialog while git clones',
    );
    equal(await projectNames(page), [], 'the list while git clones');
    await page.click('#cl-cancel');
    await page.locator('#cl').waitFor({ state: 'detached' });
    /* the clone went on: it is listed, and the message opens it */
    await page
      .locator('.toast, [data-panel="problems"] .prb > button', { hasText: 'Web Shop is cloned.' })
      .waitFor({ state: 'attached' });
    equal(await projectNames(page), ['Web Shop'], 'the list when git is done');
    await page.click('.toast button:text-is("Open")');
    await onPage(page, 'ide');
    await row(page, 'Web Shop').waitFor();
    equal(
      gitIn(join(firstWorkspace(program), 'web-shop'))('rev-parse', 'HEAD'),
      from.git('rev-parse', 'HEAD'),
      'the commit of the clone',
    );
  } finally {
    await program.stop();
  }
});

await browser.close();
await site.close();
process.exit(done('tests of a clone in a browser'));
