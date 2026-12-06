/* The web pages of a clone in a browser on the program (spec 099, phase 2): node test/e2e/pages.mjs [name]. The Atlas
   example is in a repository as it is in this one, beside the components its links lead to. Each of its six pages
   opens with the page tool and shows what the showcase shows; looking at a page changes no file; a section that is a
   component of the project opens it; a page follows its page.html and its page.css; a page made to do harm runs and
   loads nothing; a page.html that is cut short is an error and no page, and is repaired as text; and a page of a
   hundred sections opens and scrolls. The scenarios of the specification's quickstart.md name the tests by a word of
   their names: "opens", "nothing changes", "follows", "runs nothing" and "error". */
import '../git-settings.mjs';
import { open as openFile, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { copyOwn } from '../../own-files.mjs';
import { harmfulPage } from './harm.mjs';
import { expand, fromEdit, row, shownText } from './page.mjs';
import { assert, committed, equal, inIde, moments, newPage, runner, startProgram } from './program.mjs';
import { serve } from './serve.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);
const site = await serve(resolve('dist'));

/* where the examples are in the repository they are kept in, which the links of the example name */
const EXAMPLES = 'hosts/_experiments/hosted/examples';
const PROJECT = `${EXAMPLES}/atlas-platform`;
/* the pages, each with its folder from the project's and the rows of the Explorer that are opened to come to it */
const PAGES = [
  ['Home', 'portal/pages/home', 'Portal', 'Pages'],
  ['Outage map', 'portal/pages/outage-map', 'Portal', 'Pages'],
  ['My usage', 'portal/pages/my-usage', 'Portal', 'Pages'],
  ['Report an outage', 'portal/pages/report-an-outage', 'Portal', 'Pages'],
  ['Admin console', 'portal/pages/admin-console', 'Portal', 'Pages'],
  /* under a link: its files are in the folder the link leads to */
  ['Sign-in page', '../components/identity-access/sign-in-page', 'Components', 'Identity and access'],
].map(([name, folder, ...under]) => ({
  name,
  folder,
  under,
  /* the link that brings it, as the IDE names one */
  linked: under[0] === 'Components' ? `${under[1]} @ develop` : '',
}));
const WIDTHS = [880, 620, 360];
/* why a web page is not changed in a real workspace (FR-007) */
const SHOWN = 'A web page is shown here, and not changed.';
/* within how long a change on disk shows, mostly and always (SC-004) */
const SOON = 2000;
const LATEST = 5000;
const USAGE = 'portal/pages/my-usage';
const HOME = 'portal/pages/home';

/* A program of its own, with the example open in a repository that holds the components beside it. change is what a
   test does to the files before they are committed. */
async function atlas(another, errors, change = async () => undefined) {
  const program = await startProgram();
  const repository = join(program.home, 'adp');
  for (const name of ['atlas-platform', 'components'])
    await copyOwn(join('examples', name), join(repository, EXAMPLES, name));
  const folder = join(repository, PROJECT);
  await change(folder);
  const git = committed(repository);
  git('branch', 'develop');
  const page = await newPage(await another(), errors);
  await inIde(page, program, repository, {}, PROJECT);
  await expand(page, 'Atlas Platform');
  return { program, repository, folder, git, page };
}
const text = (folder, path) => readFile(join(folder, path), 'utf8');
const status = git => git('status', '--porcelain', '--untracked-files=all').split('\n').filter(Boolean);
const menuItem = (page, name) =>
  page.locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${name}")`) }).first();
const properties = async page => {
  if (await page.locator('[data-panel="properties"]').isHidden()) await page.locator('[data-tw="properties"]').click();
  return page.locator('[data-panel="properties"]');
};
/* the Problems tool window, shown */
const problems = async page => {
  if (await page.locator('[data-panel="problems"]').isHidden())
    await page.locator('[data-tw="problems"]').first().click();
  return page.locator('[data-panel="problems"]');
};
const said = async page => (await (await properties(page)).innerText()).replace(/\s+/g, ' ');
/* opens a page from the Explorer, and waits for its sections */
async function openPage(page, { name, under }) {
  for (const level of under) await expand(page, level);
  await row(page, name).click();
  await page.locator('#tabs .on', { hasText: name }).waitFor();
  await page.locator('#doc .bk').first().waitFor();
}
/* what a page shows: each section with its name, the kind of box it is in, and what was built of its HTML; and how
   wide the sheet is */
const shown = page =>
  page.evaluate(() => ({
    sheet: Math.round(document.querySelector('#doc .pg').getBoundingClientRect().width),
    widths: [...document.querySelectorAll('#pg-dev button')].map(
      button => `${button.textContent}${button.classList.contains('on') ? ' (on)' : ''}`,
    ),
    sections: [...document.querySelectorAll('#doc .bk')].map(box => ({
      name: box.querySelector('.bl').textContent,
      box: box.className.replace(/\bon\b/, '').trim(),
      html: box.querySelector('.bx')?.shadowRoot?.innerHTML ?? 'no tree of its own',
      rules: box.querySelector('.bx')?.shadowRoot?.adoptedStyleSheets[0]?.cssRules.length ?? 0,
    })),
  }));
/* the text of a section's tree, and what a part of it is styled as */
const inSection = (page, at, selector, key) =>
  page.evaluate(
    ([nth, part, style]) => {
      const tree = document.querySelectorAll('#doc .bk')[nth]?.querySelector('.bx')?.shadowRoot;
      const element = part && tree ? tree.querySelector(part) : null;
      return style ? (element ? getComputedStyle(element)[style] : '') : (tree?.textContent ?? '');
    },
    [at, selector, key],
  );
/* from here on it is counted how often the document area is without a section of a page */
const watchEmpty = page =>
  page.evaluate(() => {
    window.empty = 0;
    new MutationObserver(() => {
      if (!document.querySelector('#doc .pg .bk')) window.empty++;
    }).observe(document.querySelector('#doc'), { childList: true, subtree: true });
  });

await test('each of the six pages of a clone opens with the page tool and shows what the showcase shows, at the three widths; a section that is clicked is marked and shows in the Properties as in the showcase, without a way to change it; and page.html, page.css and a loose .html file open as text', async ({
  another,
  errors,
}) => {
  const { program, folder, git, page } = await atlas(another, errors, at =>
    writeFile(join(at, 'portal/loose.html'), '<!doctype html>\n<p>Loose</p>\n'),
  );
  try {
    const showcase = await newPage(await another(), errors);
    await showcase.goto(site.url + 'ide/index.html?backend=browser');
    await showcase.waitForFunction(() => document.documentElement.classList.contains('ready'));

    for (const one of PAGES) {
      await openPage(page, one);
      await openPage(showcase, one);
      equal(
        await page.locator('#dm button').allInnerTexts(),
        await showcase.locator('#dm button').allInnerTexts(),
        `the ways ${one.name} shows in`,
      );
      for (const width of WIDTHS) {
        for (const window of [page, showcase]) {
          await window.locator(`#pg-dev [data-w="${width}"]`).click();
          await window.locator(`#pg-dev [data-w="${width}"].on`).waitFor();
        }
        const real = await shown(page);
        const example = await shown(showcase);
        assert(real.sections.length >= 2, `${one.name} shows ${real.sections.length} sections.`);
        assert(
          real.sections.every(section => section.rules > 0 && section.html.length > 20),
          `${one.name} has a section that shows nothing: ${JSON.stringify(real.sections.map(s => s.name))}`,
        );
        equal(real, example, `${one.name} at ${width}, beside the showcase`);
        assert(real.sheet <= width, `${one.name} is ${real.sheet} wide at ${width}.`);
      }
      /* each section is marked by a click and shows in the Properties, as in the showcase, and nothing there changes
         it */
      const count = await page.locator('#doc .bk').count();
      /* where the page says its components are from, in its .adp */
      const from = /^from: "(.+)"$/m.exec(await text(folder, `${one.folder}/.adp`))?.[1];
      assert(from, `${one.name} does not say where its components are from.`);
      /* The showcase says it of the design system as the project has it; a page says it in its own .adp, and one
         that a link brings may follow another version. */
      const fromShowcase = sheet => sheet.replace(/ From Design system @ \S+ /, ` From ${from} `);
      for (let at = 0; at < count; at++) {
        for (const window of [page, showcase]) {
          await window.locator('#doc .bk').nth(at).click();
          await window.locator(`#doc .bk.on[data-el="${at}"]`).waitFor();
        }
        equal(await page.locator('#doc .bk.on').count(), 1, `how many sections of ${one.name} are marked`);
        const name = await page.locator('#doc .bk.on .bl').innerText();
        await (await properties(page)).locator('.pg-head b', { hasText: name }).first().waitFor();
        await (await properties(showcase)).locator('.pg-head b', { hasText: name }).first().waitFor();
        const sheet = await said(page);
        assert(
          sheet.includes(`Section on ${one.name}`) && sheet.includes(`Position ${at + 1} of ${count}`),
          `the Properties of section ${at + 1} of ${one.name} say: ${sheet}`,
        );
        equal(
          sheet,
          fromShowcase(await said(showcase)),
          `the Properties of section ${at + 1} of ${one.name}, beside the showcase`,
        );
        assert(
          sheet.includes(` From ${from} `) || / From \S+ @ \S+ Position /.test(sheet),
          `section ${at + 1} of ${one.name} does not say where its component is from: ${sheet}`,
        );
        equal(
          await page.locator('[data-panel="properties"] .pgrid').locator('input, select, textarea, button').count(),
          0,
          `how many fields of section ${at + 1} of ${one.name} can be changed`,
        );
      }
    }
    equal(status(git), [], 'what git says changed after every page was opened beside the showcase');

    /* the two files of a page are text in the File System view, and so is an .html file that is of no page */
    await row(page, 'Pages').click({ button: 'right' });
    await menuItem(page, 'View As').click();
    await menuItem(page, 'View As')
      .locator('.menu > .mi', { has: page.locator(':scope > span:text-is("File System")') })
      .first()
      .click();
    await expand(page, 'my-usage');
    for (const name of ['page.html', 'page.css']) {
      await row(page, name).click();
      await page.locator('#tabs .on', { hasText: name }).waitFor();
      await page.locator('#doc .code').waitFor();
      equal(
        (await shownText(page)).trimEnd(),
        (await text(folder, `${USAGE}/${name}`)).trimEnd(),
        `${name} of a page, as text`,
      );
      equal(await page.locator('#doc .bk').count(), 0, `how many sections ${name} shows as text`);
    }
    await row(page, 'Portal').click({ button: 'right' });
    await menuItem(page, 'View As').click();
    await menuItem(page, 'View As')
      .locator('.menu > .mi', { has: page.locator(':scope > span:text-is("File System")') })
      .first()
      .click();
    await row(page, 'loose.html').click();
    await page.locator('#tabs .on', { hasText: 'loose.html' }).waitFor();
    await page.locator('#doc .code').waitFor();
    equal((await shownText(page)).trimEnd(), '<!doctype html>\n<p>Loose</p>', 'a loose .html file, as text');
    equal(await page.locator('#doc .bk').count(), 0, 'how many sections a loose .html file shows');
    equal(status(git), [], 'what git says changed after the files were opened as text');
  } finally {
    await program.stop();
  }
});

await test('nothing changes a page: with every page opened, every section clicked and every width chosen, the Toolbox offers nothing and says why, the Properties have no field, and git finds no file of the project changed', async ({
  another,
  errors,
}) => {
  const { program, repository, git, page } = await atlas(another, errors);
  try {
    const before = await moments(repository);
    for (const one of PAGES) {
      await openPage(page, one);
      const count = await page.locator('#doc .bk').count();
      for (const width of WIDTHS) {
        await page.locator(`#pg-dev [data-w="${width}"]`).click();
        await page.locator(`#pg-dev [data-w="${width}"].on`).waitFor();
        for (let at = 0; at < count; at++) {
          await page.locator('#doc .bk').nth(at).click();
          await page.locator(`#doc .bk.on[data-el="${at}"]`).waitFor();
          const name = await page.locator('#doc .bk.on .bl').innerText();
          await (await properties(page)).locator('.pg-head b', { hasText: name }).first().waitFor();
          equal(
            await page.locator('[data-panel="properties"] .pgrid').locator('input, select, textarea, button').count(),
            0,
            `how many fields of section ${at + 1} of ${one.name} can be changed at ${width}`,
          );
        }
      }
      /* the Toolbox offers nothing for the page, and says why; so do the Properties of the page itself */
      if (await page.locator('[data-panel="toolbox"]').isHidden()) await page.locator('[data-tw="toolbox"]').click();
      await page.locator('#toolbox .tx-lock').waitFor();
      /* what a link brings says that first: nothing of it is changed here, whatever it is */
      equal(
        (await page.locator('#toolbox .tx-lock').innerText()).trim(),
        one.linked ? `Read-only, from ${one.linked}` : SHOWN,
        `why ${one.name} is not changed`,
      );
      equal(
        await page.locator('#toolbox .tx-e:not(:disabled)').count(),
        0,
        `how many entries of the Toolbox can be added to ${one.name}`,
      );
      const entries = page.locator('#toolbox .tx-e');
      if (await entries.count()) await entries.first().dblclick({ force: true });
      equal(await page.locator('#doc .bk').count(), count, `how many sections ${one.name} has after the Toolbox`);
      await row(page, one.name).click();
      await (await properties(page)).locator('.pg-head b', { hasText: one.name }).first().waitFor();
      assert(
        (await said(page)).includes(one.linked ? `Access Read-only, from ${one.under[1]} ` : `Access ${SHOWN}`),
        `the Properties of ${one.name} say: ${await said(page)}`,
      );
    }

    /* every page was opened, every section clicked and every width chosen: no file is another (SC-003) */
    equal(status(git), [], 'what git says changed after looking at every page');
    equal(git('status', '--porcelain', '--ignored'), '', 'what git says is there beside the project');
    equal(await moments(repository), before, 'when each file was last changed');
    await problems(page);
    equal(await page.locator('[data-panel="problems"] .prb > button').count(), 0, 'how many problems there are');
  } finally {
    await program.stop();
  }
});

await test('a section that is a component of the project says where the component is from and opens it on a double click, also where the level it is in was never opened', async ({
  another,
  errors,
}) => {
  /* the table of the outage map is a runbook of the project, which is two levels down in a level nobody opens here */
  const { program, git, page } = await atlas(another, errors, async at => {
    const adp = 'portal/pages/outage-map/.adp';
    const was = await text(at, adp);
    const line = '{ id: table, name: "Table", type: table, ';
    assert(was.includes(line), 'The outage map has no line for its table.');
    await writeFile(join(at, adp), was.replace(line, `${line}component: 2gvh1tijgj8nyt3338rb332xs, `));
  });
  try {
    await openPage(page, PAGES[1]);
    equal(await row(page, 'Runbooks').count(), 0, 'whether the level of the component is open');
    const table = page.locator('#doc .bk:has(.bl:text-is("Table"))');
    await table.click();
    const sheet = await properties(page);
    await sheet.locator('.pg-head b', { hasText: 'Table' }).first().waitFor();
    await sheet.locator('.pr', { hasText: 'Runbooks, in this project' }).waitFor({ timeout: SOON });
    assert(!(await said(page)).includes('is not found'), `the Properties of the section say: ${await said(page)}`);
    await table.dblclick();
    await page.locator('#tabs .on', { hasText: 'Pipeline failure' }).waitFor({ timeout: SOON });
    equal(
      (await page.locator('#crumbs').innerText()).replace(/\s+/g, ' ').trim(),
      'Atlas Platform Documentation Runbooks Pipeline failure',
      'where a double click on the section leads',
    );
    /* and the component that a link brings: where it is from, and the double click */
    await row(page, 'Outage map').click();
    const map = page.locator('#doc .bk:has(.bl:text-is("Live outage map"))');
    await map.click();
    await sheet.locator('.pr', { hasText: 'outage-map @ develop' }).waitFor({ timeout: SOON });
    await map.dblclick();
    await page.locator('#tabs .on', { hasText: 'Live outage map' }).waitFor({ timeout: SOON });
    /* a section that is no component of the project leaves the page where it is */
    await row(page, 'Outage map').click();
    await page.locator('#doc .bk:has(.bl:text-is("Heading"))').dblclick();
    await page.waitForTimeout(300);
    equal(await page.locator('#tabs .on').innerText(), 'Outage map', 'what shows after a double click on a heading');
    equal(status(git), [], 'what git says changed');
  } finally {
    await program.stop();
  }
});

await test('a page follows its files: a change of page.html and of page.css on disk shows within two seconds in at least nine of ten tries and always within five, and the page is never empty in between', async ({
  another,
  errors,
}) => {
  const { program, folder, page } = await atlas(another, errors);
  try {
    await openPage(page, PAGES[0]);
    const sections = await page.locator('#doc .bk').count();
    /* the heading of the hero, which is the second section of the page */
    const HEADING = 'Is the power on in your street?';
    await watchEmpty(page);
    const html = await text(folder, `${HOME}/page.html`);
    const css = await text(folder, `${HOME}/page.css`);
    assert(html.includes(`<h2>${HEADING}</h2>`), 'The hero of the page has no heading to change.');
    /* how long each change takes to show, in the order they were made; a file is written where it is, as an editor
       writes it */
    const took = { 'page.html': [], 'page.css': [] };
    for (let nth = 1; nth <= 10; nth++) {
      let started = Date.now();
      await writeFile(
        join(folder, `${HOME}/page.html`),
        html.replace(`<h2>${HEADING}</h2>`, `<h2>Is the power on in street ${nth}?</h2>`),
      );
      await page.waitForFunction(
        expected => {
          const tree = document.querySelectorAll('#doc .bk')[1]?.querySelector('.bx')?.shadowRoot;
          return tree?.querySelector('h2')?.textContent === expected;
        },
        `Is the power on in street ${nth}?`,
        { timeout: LATEST, polling: 20 },
      );
      took['page.html'].push(Date.now() - started);
      started = Date.now();
      await writeFile(join(folder, `${HOME}/page.css`), `${css}\n.b-hero h2 { color: rgb(${nth}, 0, 0); }\n`);
      await page.waitForFunction(
        expected => {
          const tree = document.querySelectorAll('#doc .bk')[1]?.querySelector('.bx')?.shadowRoot;
          const heading = tree?.querySelector('h2');
          return !!heading && getComputedStyle(heading).color === expected;
        },
        `rgb(${nth}, 0, 0)`,
        { timeout: LATEST, polling: 20 },
      );
      took['page.css'].push(Date.now() - started);
      equal(await page.locator('#doc .bk').count(), sections, `how many sections show after change ${nth}`);
    }
    console.log(
      '      ' +
        Object.entries(took)
          .map(([name, times]) => `${name}: ${times.join(', ')} ms`)
          .join('; '),
    );
    for (const [name, times] of Object.entries(took)) {
      const late = times.filter(time => time > SOON);
      assert(late.length <= 1, `A change of ${name} took ${times.join(', ')} ms to show.`);
      assert(Math.max(...times) <= LATEST, `A change of ${name} took ${Math.max(...times)} ms to show.`);
    }
    equal(await page.evaluate(() => window.empty), 0, 'how often the page was empty in between');
    /* the page keeps the section that was marked while it follows, and the width that was chosen */
    await page.locator('#pg-dev [data-w="620"]').click();
    await page.locator('#doc .bk').nth(1).click();
    await writeFile(join(folder, `${HOME}/page.html`), html);
    await page.waitForFunction(
      expected =>
        document.querySelectorAll('#doc .bk')[1]?.querySelector('.bx')?.shadowRoot?.querySelector('h2')?.textContent ===
        expected,
      HEADING,
      { timeout: LATEST },
    );
    equal(
      [await page.locator('#doc .bk.on').getAttribute('data-el'), await page.locator('#pg-dev .on').innerText()],
      ['1', 'Tablet'],
      'the section that is marked and the width, after the page followed its file',
    );
  } finally {
    await program.stop();
  }
});

await test('a page that is opened while its page.html is being written where it is, emptied first and filled a moment later, shows whole: it is at no moment a file that cannot be read, in the document area or in the Problems', async ({
  another,
  errors,
}) => {
  const { program, folder, page } = await atlas(another, errors);
  try {
    for (const level of PAGES[0].under) await expand(page, level);
    const list = await problems(page);
    const before = await list.locator('.prb').allInnerTexts();
    /* from here on it is kept what the page says of a file that cannot be read */
    await page.evaluate(() => {
      window.unread = [];
      new MutationObserver(() => {
        for (const part of ['#doc', '[data-panel="problems"]']) {
          const says = document.querySelector(part)?.textContent ?? '';
          if (/cannot be read/.test(says)) window.unread.push(says.slice(0, 160));
        }
      }).observe(document.body, { childList: true, subtree: true, characterData: true });
    });
    /* A program writes the file where it is: it is empty until it is filled, and the page is opened in between. A file
       that stays empty for as long as a change takes to settle is read as the empty file it is, so a try in which
       this computer took nearly that long to fill it says nothing, and the next page is tried. */
    const SETTLES = 100;
    let filledIn = Infinity;
    for (const one of PAGES.slice(0, 5)) {
      const path = join(folder, one.folder, 'page.html');
      const html = await readFile(path, 'utf8');
      await page.evaluate(() => (window.unread = []));
      const emptied = Date.now();
      const file = await openFile(path, 'w');
      const fill = new Promise(next => setTimeout(next, 30))
        .then(() => file.writeFile(html))
        .then(() => (filledIn = Date.now() - emptied))
        .finally(() => file.close());
      await row(page, one.name).click();
      await fill;
      await page.locator('#tabs .on', { hasText: one.name }).waitFor();
      await page.locator('#doc .bk').nth(1).waitFor();
      /* and what the program hears of the change a moment later changes nothing of it */
      await page.waitForTimeout(400);
      if (filledIn < SETTLES - 20) break;
    }
    assert(filledIn < SETTLES - 20, `This computer took ${filledIn} ms to fill a file it emptied, five times.`);
    equal(await page.evaluate(() => window.unread), [], 'what was said of a file that cannot be read');
    equal(await list.locator('.prb').allInnerTexts(), before, 'the problems of the project');
  } finally {
    await program.stop();
  }
});

/* the files of a page a tool is handed as a document: page.html in the form a program writes, page.css, and the
   lines of the sections for its .adp */
function filesOf(name, made) {
  const lines = made.sections
    .filter(section => section.id)
    .map(section => {
      const said = [`id: ${section.id}`, `name: ${JSON.stringify(section.name)}`];
      if (section.component) said.push(`component: ${section.component}`);
      if (section.binding) said.push(`binding: ${JSON.stringify(section.binding)}`);
      if (section.refresh) said.push(`refresh: ${JSON.stringify(section.refresh)}`);
      return `  - { ${said.join(', ')} }`;
    });
  return {
    'page.html':
      [
        '<!doctype html>',
        '<html lang="en">',
        '<head>',
        '<meta charset="utf-8">',
        `<title>${name}</title>`,
        '<link rel="stylesheet" href="page.css">',
        '</head>',
        '<body>',
        ...made.sections.map(section => section.html),
        '</body>',
        '</html>',
      ].join('\n') + '\n',
    'page.css': made.css + '\n',
    sections: ['sections:', ...lines].join('\n') + '\n',
  };
}
/* the .adp of a page with other lines of sections */
const withSections = (adp, sections) => adp.slice(0, adp.indexOf('sections:')) + sections;

await test('a page of a clone that is made to do harm runs nothing and loads nothing, and leaves the IDE around it as it was', async ({
  another,
  errors,
}) => {
  const harm = site.url + 'harm/';
  const made = harmfulPage(harm);
  /* The page's <base> and its event handler attributes are refused by the program's Content-Security-Policy
     (base-uri 'none', script-src 'self'), and the browser says so in the console: that refusal is the page running
     and loading nothing, not an error of the IDE. Every other message is one. */
  const refusedBase =
    /violates the following Content Security Policy directive:? ("base-uri 'none'"|'script-src 'self'')/;
  const refused = [];
  const told = { push: message => (refusedBase.test(message) ? refused : errors).push(message) };
  const { program, git, page } = await atlas(another, told, async at => {
    const home = join(at, 'portal/pages/home');
    const files = filesOf('Home', made);
    await writeFile(join(home, 'page.html'), files['page.html']);
    await writeFile(join(home, 'page.css'), files['page.css']);
    await writeFile(join(home, '.adp'), withSections(await readFile(join(home, '.adp'), 'utf8'), files.sections));
  });
  try {
    page.setDefaultTimeout(15000);
    const requests = [];
    page.on('request', request => requests.push(request.url()));
    /* The IDE around a page, before the page is there. It is read once the fonts of the IDE are there: one that
       arrives from the network between the two readings makes every text another width, which is no change the
       page made. */
    const around = () =>
      page.evaluate(async () => {
        await document.fonts.ready;
        const look = element => {
          const style = getComputedStyle(element);
          const box = element.getBoundingClientRect();
          return [
            style.display,
            style.visibility,
            style.color,
            style.backgroundColor,
            style.position,
            box.width,
            box.height,
          ];
        };
        return JSON.stringify(
          ['body', '#tree', '#tree .row', '#doc', '#dm', '#crumbs'].map(selector => [
            selector,
            ...look(document.querySelector(selector)),
          ]),
        );
      });
    await openPage(page, PAGES[1]);
    const before = await around();
    await row(page, 'Home').click();
    await page.locator('#doc .bk .bl:text-is("Plain")').waitFor({ state: 'attached' });
    equal(await page.locator('#doc .bk').count(), 4, 'how many sections the page shows');
    equal(
      await page.locator('#doc .bk .bl').allInnerTexts(),
      ['Harm', 'Plain', 'Gone', '<section>'],
      'the sections of the page',
    );
    /* what was made of its sections: nothing that runs, loads or leads away */
    const drawn = await page.evaluate(() => {
      const roots = [...document.querySelectorAll('#doc .bk .bx')].map(host => host.shadowRoot).filter(Boolean);
      const all = roots.flatMap(root => [...root.querySelectorAll('*')]);
      return {
        trees: roots.length,
        made: [...new Set(all.map(element => element.localName))].filter(name =>
          ['script', 'iframe', 'object', 'embed', 'link', 'style', 'meta', 'base', 'form', 'video', 'audio'].includes(
            name,
          ),
        ),
        handlers: [...new Set(all.flatMap(element => element.getAttributeNames()))].filter(
          name => name.startsWith('on') || ['href', 'action', 'formaction', 'srcset', 'ping', 'srcdoc'].includes(name),
        ),
        loads: all
          .flatMap(element => element.getAttributeNames().map(name => element.getAttribute(name)))
          .filter(value => /url\(|harm\/|javascript:/i.test(value)),
        rules: [...(roots[0]?.adoptedStyleSheets[0]?.cssRules ?? [])]
          .map(rule => rule.cssText)
          .filter(rule => /harm\/|url\(|@font-face|@import|@namespace|:host[(-]/.test(rule)),
        text: roots.map(root => root.textContent).join(' '),
      };
    });
    equal(
      [drawn.trees, drawn.made, drawn.handlers, drawn.loads, drawn.rules],
      [4, [], [], [], []],
      'the trees of the sections, and what of them would run, load or lead away',
    );
    for (const said of ['A link', 'Click', 'Text of the page', 'Nothing is known of it'])
      assert(drawn.text.includes(said), `the page does not show "${said}"`);
    const address = page.url();
    for (const id of ['clicked', 'link', 'js', 'send', 'near', 'drawn'])
      await page.locator(`#doc .bk #${id}`).click({ force: true, timeout: 5000 });
    await page.locator('#doc .bk.on .bl:text-is("Harm")').waitFor();
    await page.locator('#pg-dev [data-w="360"]').click();
    await page.waitForTimeout(600);
    equal(await page.evaluate(() => window.harmed), undefined, 'what a script of the page did');
    equal([page.url(), page.frames().length], [address, 1], 'where the page is, and in how many frames');
    equal(
      requests.filter(url => url.includes('harm')),
      [],
      'what the browser asked for of what the page names',
    );
    /* the IDE around the page looks as it did, and no file is another */
    await row(page, 'Outage map').click();
    await page.locator('#doc .bk .bl:text-is("Live outage map")').waitFor({ state: 'attached' });
    equal(await around(), before, 'the IDE around the page');
    equal(status(git), [], 'what git says changed');
  } finally {
    await program.stop();
  }
});

await test('a page shows as text beside its designer, and the text is its page.html: what is typed there is saved to that file, the designer shows it, and Undo takes it back', async ({
  another,
  errors,
}) => {
  const { program, folder, git, page } = await atlas(another, errors);
  try {
    await openPage(page, PAGES[0]);
    const row_ = () =>
      page
        .locator('#dm button')
        .evaluateAll(list =>
          list.map(button => button.dataset.dm + (button.classList.contains('on') ? '*' : '')).join(),
        );
    equal(await row_(), 'text,designer*', 'the ways a web page shows in');
    await page.locator('#dm [data-dm="text"]').click();
    await page.locator('#doc .code.editing').waitFor();
    const was = await text(folder, `${HOME}/page.html`);
    equal((await shownText(page)).trimEnd(), was.trimEnd(), 'the text a web page shows as');
    equal((await page.locator('#tabs .on').innerText()).trim(), 'Home', 'the tab the text of a page is in');
    equal(await page.locator('#doc .bk').count(), 0, 'how many sections show beside the text of a page');
    equal(await row_(), 'text*,designer', 'the way a web page shows in once Text is chosen');

    /* a heading is typed over in the file, and the designer shows the page with it */
    const HEADING = 'Is the power on in your street?';
    const field = page.locator('#doc textarea.typed');
    await field.focus();
    await field.evaluate((area, heading) => {
      const at = area.value.indexOf(heading);
      area.setSelectionRange(at, at + heading.length);
    }, HEADING);
    await page.keyboard.type('Is the power on?');
    const typed = was.replace(HEADING, 'Is the power on?');
    const started = Date.now();
    while ((await text(folder, `${HOME}/page.html`)) !== typed) {
      assert(Date.now() - started <= LATEST, 'What was typed in the text of a page is not saved.');
      await new Promise(next => setTimeout(next, 25));
    }
    equal(
      status(git),
      [` M ${PROJECT}/${HOME}/page.html`],
      'what git says changed after the text of a page was typed in',
    );
    await page.locator('#dm [data-dm="designer"]').click();
    await page.locator('#doc .bk').first().waitFor({ timeout: SOON });
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll('#doc .bk .bx')].some(
          box => box.shadowRoot?.querySelector('h2')?.textContent === 'Is the power on?',
        ),
      null,
      { timeout: SOON },
    );
    assert((await page.locator('#doc textarea.typed').count()) === 0, 'The text of a page shows over its designer.');

    /* Undo takes back what was typed, in the file and in the designer */
    await fromEdit(page, 'Undo');
    const undone = Date.now();
    while ((await text(folder, `${HOME}/page.html`)) !== was) {
      assert(Date.now() - undone <= LATEST, 'Undo does not take back what was typed in the text of a page.');
      await new Promise(next => setTimeout(next, 25));
    }
    await page.waitForFunction(
      heading =>
        [...document.querySelectorAll('#doc .bk .bx')].some(
          box => box.shadowRoot?.querySelector('h2')?.textContent === heading,
        ),
      HEADING,
      { timeout: SOON },
    );
    equal(status(git), [], 'what git says changed after Undo');
  } finally {
    await program.stop();
  }
});

await test('a page whose page.html is cut short is an error within two seconds and no page, is repaired as text from the Problems, and shows again within two seconds of its repair', async ({
  another,
  errors,
}) => {
  const { program, folder, git, page } = await atlas(another, errors);
  try {
    await openPage(page, PAGES[0]);
    const sections = await page.locator('#doc .bk').count();
    const whole = await text(folder, `${HOME}/page.html`);
    /* somebody leaves the file behind in the middle of a section */
    const cut = whole.slice(0, whole.indexOf('<section id="hero">') + '<section id="hero"><div class="b-hero">'.length);
    await problems(page);
    const broken = Date.now();
    await writeFile(join(folder, `${HOME}/page.html`), cut);
    const line = page.locator('[data-panel="problems"] .prb > button', {
      hasText: `${HOME}/page.html cannot be read. It ends inside`,
    });
    await line.waitFor({ timeout: SOON });
    const said = Date.now() - broken;
    await page.locator('#doc #unread').waitFor({ timeout: SOON });
    equal(await page.locator('#doc .bk').count(), 0, 'how many sections show of a page that cannot be read');
    equal(await page.locator('[data-panel="problems"] .prb > button').count(), 1, 'how many problems there are');
    /* the error opens the file as text, where it is put right as any text is */
    await line.locator('.btn.act', { hasText: 'Open as Text' }).click();
    await page.locator('#tabs .on', { hasText: 'page.html' }).waitFor();
    await page.locator('#doc .code.editing', { hasText: '<section id="hero">' }).waitFor();
    await page.locator('#doc .code.editing').click();
    await page.keyboard.press('Control+a');
    const repaired = Date.now();
    await page.keyboard.insertText(whole);
    /* what was typed is saved a moment later: the file is repaired once it is whole on disk */
    while ((await text(folder, `${HOME}/page.html`)) !== whole) {
      assert(Date.now() - repaired <= LATEST, 'What was typed is not saved.');
      await new Promise(next => setTimeout(next, 25));
    }
    const saved = Date.now();
    await line.waitFor({ state: 'detached', timeout: SOON });
    console.log(`      The error: ${said} ms; gone ${Date.now() - saved} ms after the file was whole again`);
    equal(await text(folder, `${HOME}/page.html`), whole, 'page.html after it was repaired as text');
    await row(page, 'Home').click();
    await page.locator('#doc .bk').first().waitFor({ timeout: SOON });
    assert(Date.now() - repaired <= LATEST, `The page took ${Date.now() - repaired} ms to show after its repair.`);
    equal(await page.locator('#doc .bk').count(), sections, 'how many sections show after the repair');
    equal(status(git), [], 'what git says changed once the file is as it was');

    /* a file that is taken away is an error that names it, with nothing to open; the page shows when it is back */
    await problems(page);
    const css = await text(folder, `${HOME}/page.css`);
    await rm(join(folder, `${HOME}/page.css`));
    const gone = page.locator('[data-panel="problems"] .prb > button', {
      hasText: `"Home" is a web page and its file, ${HOME}/page.css, is not there.`,
    });
    await gone.waitFor({ timeout: SOON });
    await page.locator('#doc #unread').waitFor({ timeout: SOON });
    equal(await gone.locator('.btn.act').count(), 0, 'what the error of a file that is gone offers');
    await writeFile(join(folder, `${HOME}/page.css`), css);
    await gone.waitFor({ state: 'detached', timeout: SOON });
    await page.locator('#doc .bk').first().waitFor({ timeout: SOON });
    equal(await page.locator('#doc .bk').count(), sections, 'how many sections show once the file is back');
    equal(status(git), [], 'what git says changed once the file is back');
  } finally {
    await program.stop();
  }
});

await test('a page of a hundred sections is shown, scrolls and marks a section while the IDE goes on answering', async ({
  another,
  errors,
}) => {
  const COUNT = 100;
  const made = {
    css: '.blk { padding: 14px 18px; border-bottom: 1px solid rgb(200, 200, 200); } .blk b { display: block; }',
    sections: Array.from({ length: COUNT }, (_, at) => ({
      id: `s${at + 1}`,
      name: `Section ${at + 1}`,
      binding: 'Static',
      refresh: 'On load',
      html: `<section id="s${at + 1}"><div class="blk"><b>Section ${at + 1}</b><p>What the section says, in a line of text that is long enough to wrap where the page is narrow.</p></div></section>`,
    })),
  };
  const { program, git, page } = await atlas(another, errors, async at => {
    const home = join(at, 'portal/pages/home');
    const files = filesOf('Home', made);
    await writeFile(join(home, 'page.html'), files['page.html']);
    await writeFile(join(home, 'page.css'), files['page.css']);
    await writeFile(join(home, '.adp'), withSections(await readFile(join(home, '.adp'), 'utf8'), files.sections));
  });
  try {
    const started = Date.now();
    await openPage(page, PAGES[0]);
    await page.waitForFunction(count => document.querySelectorAll('#doc .bk').length === count, COUNT);
    const opened = Date.now() - started;
    assert(opened <= LATEST, `The page took ${opened} ms to open.`);
    /* it scrolls to its last section, which is marked by a click and shows in the Properties */
    const last = page.locator('#doc .bk').nth(COUNT - 1);
    await last.scrollIntoViewIfNeeded();
    const scrolled = await page.evaluate(() => {
      const scroller = [...document.querySelectorAll('#doc *')].find(
        element => element.scrollHeight > element.clientHeight + 200 && element.scrollTop > 0,
      );
      return scroller ? scroller.scrollTop : 0;
    });
    assert(scrolled > 1000, `The page scrolled ${scrolled} px to its last section.`);
    const clicked = Date.now();
    await last.click();
    await (
      await properties(page)
    )
      .locator('.pg-head b', { hasText: `Section ${COUNT}` })
      .first()
      .waitFor();
    assert(Date.now() - clicked <= SOON, `A click on a section took ${Date.now() - clicked} ms.`);
    assert((await said(page)).includes(`Position ${COUNT} of ${COUNT}`), `the Properties say: ${await said(page)}`);
    equal(
      await inSection(page, COUNT - 1, '', ''),
      `Section ${COUNT}What the section says, in a line of text that is long enough to wrap where the page is narrow.`,
      'what the last section shows',
    );
    /* the IDE goes on answering: another page opens */
    await row(page, 'My usage').click();
    await page.locator('#tabs .on', { hasText: 'My usage' }).waitFor({ timeout: SOON });
    equal(status(git), [], 'what git says changed');
  } finally {
    await program.stop();
  }
});

await site.close();
await browser.close();
process.exit(done('tests of the web pages of a clone'));
