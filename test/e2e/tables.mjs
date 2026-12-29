/* The knowledge tables of a clone in a browser on the program: node test/e2e/tables.mjs [name]. A table opens in its
   own tool, as in the online version, and is read from its file; what is changed in the tool is that line of its file and
   nothing else, a change in a terminal shows, what was changed is there when the program is started again, and a
   file its tool cannot read says so and is repaired as text. */
import '../git-settings.mjs';
import { chmod, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { parse } from 'yaml';
import { chooseNew, expand, retyped, row, typed, typeOver } from './page.mjs';
import {
  assert,
  cloneOfExample,
  equal,
  filesUnder,
  inIde,
  newPage,
  onPage,
  open,
  runner,
  startProgram,
} from './program.mjs';
import { RISKS as RISK_IDS, TECHNOLOGIES } from './example-ids.mjs';
import { columnsOfRisks } from './table-columns.mjs';
import { relationsOfRisks } from './table-relations.mjs';
import { rowsOfTechnologies } from './table-rows.mjs';
import { viewsOfRisks } from './table-views.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);

/* within how long a change of the tool is in its file (SC-002) */
const SOON = 1000;
/* within how long a change of the file shows in the page */
const SHOWS = 2000;
const KNOWLEDGE = 'knowledge';
const TABLE = `${KNOWLEDGE}/technologies.adp`;

/* a program of its own with a clone of the Smart Charging Strategy example open in the IDE, its tables in sight */
async function charging(another, errors, person = {}) {
  const program = await startProgram();
  const clone = await cloneOfExample(program.home, 'smart-charging-strategy');
  const page = await newPage(await another(), errors);
  await inIde(page, program, clone.folder, person);
  await expand(page, 'Smart Charging Strategy');
  await expand(page, 'Knowledge');
  return { program, clone, page };
}
const text = (clone, path) => readFile(join(clone.folder, path), 'utf8');
const put = (clone, path, content) => writeFile(join(clone.folder, path), content);
/* waits until a file of the clone is as somebody expects it */
async function onDisk(clone, path, is, within = SOON) {
  const until = Date.now() + within;
  for (;;) {
    const now = await text(clone, path);
    if (is(now)) {
      return now;
    }
    assert(Date.now() < until, `${path} is not as expected within ${within} ms: ${JSON.stringify(now.slice(-200))}`);
    await new Promise(next => setTimeout(next, 25));
  }
}
/* Waits until the program has carried out every command it began. A file holds a change a moment before the
   command that made it is done, and a command the program was stopped in the middle of is taken back when the project
   is opened again: so a test that stops the program waits for this first. The program removes the folder of a command
   that was taken back or made one with the next while this looks, so the folders are read one by one and a folder
   that is gone holds nothing: a scan of them all at once ends with an error when it meets one. */
async function carriedOut(program, within = 3000) {
  const until = Date.now() + within;
  for (;;) {
    const journals = (await filesUnder(program.home)).filter(name => name.endsWith('journal.json'));
    const states = await Promise.all(
      journals.map(name =>
        readFile(name, 'utf8').then(
          journal => JSON.parse(journal).state,
          () => 'gone',
        ),
      ),
    );
    if (!states.includes('doing')) {
      return;
    }
    assert(Date.now() < until, `A command of the program is not carried out within ${within} ms.`);
    await new Promise(next => setTimeout(next, 25));
  }
}
const status = clone => clone.git('status', '--porcelain', '--untracked-files=all').split('\n').filter(Boolean);
/* the lines git diff takes away and adds, without what it says of the file */
const changedLines = (clone, path) =>
  clone
    .git('diff', '--', path)
    .split('\n')
    .filter(line => /^[-+]/.test(line) && !/^(---|\+\+\+) /.test(line));
/* the lines one text of a file has and another has not, each way */
const differs = (before, after) => ({
  gone: before.split('\n').filter(line => !after.split('\n').includes(line)),
  came: after.split('\n').filter(line => !before.split('\n').includes(line)),
});

const openTool = async (page, name) => {
  await row(page, name).dblclick();
  await page.locator('#tabs .on', { hasText: name }).waitFor();
  await page.locator('#doc .tool').waitFor();
};
const properties = async page => {
  if (await page.locator('[data-panel="properties"]').isHidden()) {
    await page.locator('[data-tw="properties"]').click();
  }
  return page.locator('[data-panel="properties"]');
};
const field = (page, label) => page.locator(`[data-panel="properties"] [data-f="${label}"]`).first();
const typeIn = (page, label, value) => typeOver(field(page, label), value);
/* The property "Since" gets another name in the Properties, once they show the property: a row has a field "Name" as
   well, for its own name. */
const renameSince = async page => {
  await mark(page, `p.${TECHNOLOGIES.since}`).click();
  await properties(page);
  await page
    .locator('.pg-head', { hasText: /Since\s*Property/ })
    .waitFor({ timeout: SHOWS })
    .catch(async () => {
      throw new Error(
        `The Properties do not show the property that was clicked within ${SHOWS} ms: ${(await page.locator('.pg-head').innerText()).replace(/\s+/g, ' ')}`,
      );
    });
  await typeIn(page, 'Name', 'First seen');
};
const mark = (page, element) => page.locator(`#doc [data-el="${element}"]`);
/* shows another view of a table by a press on its tab: showing it is an edit, and the table is in the view once its
   tab says so and is the one that is marked */
const showView = async (page, at) => {
  await mark(page, `v.${at}`).click();
  await page.locator(`#doc .km-view.on.pk[data-el="v.${at}"]`).waitFor();
};
const toolbox = async page => {
  if (await page.locator('[data-panel="toolbox"]').isHidden()) {
    await page.locator('[data-tw="toolbox"]').click();
  }
  await page.locator('#toolbox').waitFor();
};
const countOf = (page, selector) => page.locator(`#doc ${selector}`).count();
/* what a table shows: the names of its rows, of its columns, which are the headers of its properties and not the one
   that adds a property, and of its views */
const shownRows = page =>
  page.locator('#doc tbody tr').evaluateAll(list => list.map(tr => tr.querySelector('.ttl').value));
const columns = async page =>
  (await page.locator('#doc thead th[data-el]').allInnerTexts()).map(name => name.trim()).join();
const views = async page => (await page.locator('#doc .km-view').allInnerTexts()).map(name => name.trim()).join();
const sum = (page, property) => page.locator(`#doc [data-sum="${property}"]`).textContent();
const rowsShow = (page, count, within = SHOWS) =>
  page
    .waitForFunction(expected => document.querySelectorAll('#doc tbody tr').length === expected, count, {
      timeout: within,
    })
    .catch(async () => {
      equal(await countOf(page, 'tbody tr'), count, 'how many rows the table shows');
    });
const problems = page => page.locator('[data-panel="problems"] .prb > button');
const menuItem = (page, name) =>
  page.locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${name}")`) }).first();

await test('opens: each of the four tables of a clone opens with the table tool and shows what the online version shows, read from its file', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await charging(another, errors);
  try {
    for (const [name, shows, rows, has] of [
      [
        'Technologies',
        'Name,Maturity,Tags,Since,In the strategy,Owner,Shown in',
        8,
        'All technologies,In the strategy,By maturity',
      ],
      ['Stakeholders', 'Name,Role,Wants,Their part in', 5, 'Everyone,Who decides'],
      ['Milestones', 'Name,Date,State,Needs,Owner,Comes after,Planned in', 4, 'All milestones,At risk'],
      ['Risks', 'Name,Severity,Chance in 5,Threatens,About,Handled,Seen in', 4, 'All risks,Open,High'],
    ]) {
      await openTool(page, name);
      await page.locator('#doc .km-sheet').waitFor();
      await rowsShow(page, rows);
      equal(await columns(page), shows, `the columns of ${name}`);
      equal(await views(page), has, `the views of ${name}`);
      equal(await countOf(page, '.code'), 0, `how many texts show for ${name}`);
    }
    /* what the online version shows of a table: what its columns come to, each value as its type, a view with its filter
       and its order, and a relation that leads to the table its rows are of */
    await openTool(page, 'Technologies');
    equal(
      [
        await sum(page, TECHNOLOGIES.name),
        await sum(page, TECHNOLOGIES.since),
        await sum(page, TECHNOLOGIES.chosen),
        await sum(page, TECHNOLOGIES.maturity),
      ].join(', '),
      'Count 8, Range 12, Checked 4, Unique 5',
      'what the columns come to',
    );
    const first = page.locator(`#doc [data-el="r.${TECHNOLOGIES['smart-charging']}"]`);
    equal(
      [
        await first.locator('select.km-pick').evaluate(pick => pick.selectedOptions[0].textContent),
        (await first.locator('.t-multipleSelection .pill').allInnerTexts()).join('+'),
        await first.locator('.t-checkbox input').isChecked(),
        await first.locator('.km-rel').innerText(),
        await first.locator('.kl').getAttribute('title'),
      ].join(', '),
      'On the slope, vehicle+grid, true, The grid operator, Open Technology hype cycle',
      'what a row shows of its values',
    );
    /* The view a table is left in is kept with the table, as its definition says ("Switching views is an edit"): one
       line of its file, which is gone again in its first view. */
    const technologies = await text(clone, TABLE);
    await showView(page, 1);
    equal(
      (await shownRows(page)).join(),
      'Smart meters,Smart charging,Dynamic tariffs,Flexibility markets',
      'the rows of a view with a filter, in its order',
    );
    equal(
      (await page.locator('#doc [data-says="filter"]').innerText()).trim(),
      'In the strategy is checked',
      'what the view says it is filtered by',
    );
    equal(
      differs(technologies, await onDisk(clone, TABLE, now => now.includes('activeView'))),
      { gone: [], came: [`activeView: ${TECHNOLOGIES['in-the-strategy']}`] },
      'what showing another view did to the file',
    );
    await showView(page, 0);
    await onDisk(clone, TABLE, now => now === technologies);
    await page.locator(`#doc [data-el="r.${TECHNOLOGIES['vehicle-to-grid']}"] .km-rel .ilk`).click();
    await page.locator('#tabs .on', { hasText: 'Stakeholders' }).waitFor();
    assert(
      (await shownRows(page)).includes('Charge point operators'),
      'A relation does not lead to the table its rows are of.',
    );
    /* the Toolbox offers for a table what it offers in the online version */
    await toolbox(page);
    equal(
      (await page.locator('#toolbox [data-entry]').evaluateAll(list => list.map(one => one.dataset.entry))).join(' '),
      'row text number selection multipleSelection checkbox date relation rollup view',
      'what the Toolbox offers for a table',
    );
    /* and looking at the tables changed no file */
    equal(status(clone), [], 'what git says changed after the tables were looked at');
  } finally {
    await program.stop();
  }
});

await test('one line: a row added, a cell changed and a property renamed are each that line of the file within a second, a view added is its line and the one that says the table is left in it, Undo takes each back, and they are there when the program is started again', async ({
  another,
  errors,
}) => {
  const begun = await charging(another, errors, { keep: true });
  const { clone, page } = begun;
  let { program } = begun;
  try {
    await openTool(page, 'Technologies');
    await rowsShow(page, 8);
    const was = await text(clone, TABLE);
    let before = was;
    /* what one change did to the file, and that git names the table's file alone */
    const changed = async (what, is) => {
      const now = await onDisk(clone, TABLE, is);
      const { gone, came } = differs(before, now);
      equal(status(clone), [` M ${TABLE}`], `what git says changed after ${what}`);
      before = now;
      return { gone, came };
    };

    /* a row is added: one line more, and its name is typed in its cell: that line again */
    await page.locator('#doc #km-row').click();
    await page.locator('#doc tbody tr.on').waitFor();
    let { gone, came } = await changed('a row was added', now => now.split('\n').length === was.split('\n').length + 1);
    equal(gone, [], 'the lines a new row took away');
    assert(came.length === 1 && /^ {2}- \{ id: [\w-]+(, cells: \[.*\])? \}$/.test(came[0]), `A new row is ${came}.`);
    await page.locator('#doc tbody tr.on .ttl').fill('Heat pumps');
    await page.locator('#doc tbody tr.on .ttl').press('Enter');
    ({ gone, came } = await changed('a row was named', now => now.includes('text: "Heat pumps"')));
    assert(
      gone.length === 1 &&
        came.length === 1 &&
        came[0].includes(`{ property: ${TECHNOLOGIES.name}, text: "Heat pumps" }`),
      `Naming a row took away ${JSON.stringify(gone)} and added ${JSON.stringify(came)}.`,
    );

    /* a cell is changed in its place */
    const since = page.locator(`#doc [data-el="r.${TECHNOLOGIES['smart-meters']}"] [data-c="${TECHNOLOGIES.since}"]`);
    await since.fill('2009');
    await since.press('Enter');
    ({ gone, came } = await changed('a cell was changed', now => now.includes('number: 2009')));
    equal(
      [gone.length, came.length, gone[0].replace('number: 2012', 'number: 2009') === came[0]],
      [1, 1, true],
      'the lines a cell that was changed took away and added',
    );

    /* a property gets another name */
    await renameSince(page);
    await page.locator('#doc thead th:text-is("First seen")').waitFor();
    ({ gone, came } = await changed('a property was renamed', now => now.includes('name: "First seen"')));
    equal(
      [gone, came],
      [
        [`  - { id: ${TECHNOLOGIES.since}, name: "Since", type: number }`],
        [`  - { id: ${TECHNOLOGIES.since}, name: "First seen", type: number }`],
      ],
      'the lines a property that was renamed took away and added',
    );

    /* a view is added, and the table is left in it: its line, and the line that names the view the table is in */
    await page.locator('#doc #km-view').click();
    await page.locator('#doc .km-view.on:text-is("View 4")').waitFor();
    ({ gone, came } = await changed('a view was added', now => now.includes('name: "View 4"')));
    equal(gone, [], 'the lines a new view took away');
    const made = /^ {2}- \{ id: ([\w-]+), name: "View 4" \}$/.exec(came.find(line => line.startsWith(' ')) ?? '')?.[1];
    assert(made && came.length === 2 && came.includes(`activeView: ${made}`), `A new view is ${JSON.stringify(came)}.`);

    /* all of it is five lines of git diff that came and two that went, and nothing of the rest of the file */
    const lines = changedLines(clone, TABLE);
    equal(
      [lines.filter(line => line.startsWith('+')).length, lines.filter(line => line.startsWith('-')).length],
      [5, 2],
      'how many lines git diff adds and takes away',
    );

    /* each was a command of its own: five times Undo is the file as it was */
    for (let times = 0; times < 5; times++) {
      await page.keyboard.press('Control+z');
    }
    await onDisk(clone, TABLE, now => now === was, 3000);
    equal(status(clone), [], 'what git says changed after Undo');
    await page.locator('#doc .km-view.on[data-el="v.0"]').waitFor();
    await rowsShow(page, 8);
    equal(await columns(page), 'Name,Maturity,Tags,Since,In the strategy,Owner,Shown in', 'the columns after Undo');
    equal(await views(page), 'All technologies,In the strategy,By maturity', 'the views after Undo');

    /* a row and a name once more, and the program is stopped and started again: a page that is opened then shows
       the table as it was left */
    await page.locator('#doc #km-row').click();
    await page.locator('#doc tbody tr.on').waitFor();
    await page.locator('#doc tbody tr.on .ttl').fill('Heat pumps');
    await page.locator('#doc tbody tr.on .ttl').press('Enter');
    await onDisk(clone, TABLE, now => now.includes('text: "Heat pumps"'));
    await renameSince(page);
    await onDisk(clone, TABLE, now => now.includes('name: "First seen"'));
    await page.locator('#doc #km-view').click();
    await onDisk(clone, TABLE, now => now.includes('name: "View 4"'));
    await carriedOut(program);
    const { home, port } = program;
    await program.stop();
    await page.locator('#status', { hasText: 'Storage offline' }).waitFor({ timeout: 15000 });
    program = await startProgram({ home, args: ['--port', String(port)] });
    const second = await page.context().newPage();
    await open(second, program, 'projects/');
    await onPage(second, 'projects');
    await second.locator('.pj-row').first().dblclick();
    await onPage(second, 'ide');
    await expand(second, 'Smart Charging Strategy');
    await expand(second, 'Knowledge');
    await openTool(second, 'Technologies');
    await rowsShow(second, 9);
    assert((await shownRows(second)).includes('Heat pumps'), 'A row that was added is gone after a restart.');
    equal(
      await columns(second),
      'Name,Maturity,Tags,First seen,In the strategy,Owner,Shown in',
      'the columns after a restart',
    );
    equal(await views(second), 'All technologies,In the strategy,By maturity,View 4', 'the views after a restart');
    equal(
      (await second.locator('#doc .km-view.on').innerText()).trim(),
      'View 4',
      'the view the table opens in after a restart, which is the one it was left in',
    );
  } finally {
    await program.stop();
  }
});

await test('views: every gesture of the tabs, the bar, its four editors and the headings of the groups leaves in the file what the definition of the designer says, a search writes nothing, and each gesture is one step of Undo', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await charging(another, errors);
  const RISKS = `${KNOWLEDGE}/risks.adp`;
  try {
    await openTool(page, 'Risks');
    await rowsShow(page, 4);
    const was = await text(clone, RISKS);
    const { gestures } = await viewsOfRisks(page, {
      read: async () => parse(await text(clone, RISKS)),
      leave: async () => {
        await openTool(page, 'Technologies');
        await openTool(page, 'Risks');
      },
    });
    /* what was done is the file of the table and no other */
    equal(status(clone), [` M ${RISKS}`], 'what git says changed after the views of a table were worked with');
    /* each gesture was a command of its own: taken back as often as there were gestures, the file is as it was, and
       not before */
    assert(gestures > 30, `Only ${gestures} gestures were made.`);
    for (let times = 1; times < gestures; times++) {
      await page.keyboard.press('Control+z');
    }
    await carriedOut(program);
    await page.locator('#doc .km-view.on:text-is("View 4")').waitFor();
    assert(
      (await text(clone, RISKS)) !== was,
      'The file is as it was one Undo before every gesture was taken back: a gesture was more than one step.',
    );
    await page.keyboard.press('Control+z');
    await onDisk(clone, RISKS, now => now === was, 3000);
    equal(status(clone), [], 'what git says changed after every gesture was taken back');
    await page
      .waitForFunction(() => document.querySelectorAll('#doc .km-view').length === 3, null, { timeout: SHOWS })
      .catch(() => undefined);
    equal(await views(page), 'All risks,Open,High', 'the views after every gesture was taken back');
  } finally {
    await program.stop();
  }
});

await test('cannot be read: a table left empty, cut short, with an unknown key, with two lines for one row and with the markers of a conflict is each a row in the Problems within two seconds, draws no table, and is repaired as text', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await charging(another, errors);
  try {
    await openTool(page, 'Technologies');
    await rowsShow(page, 8);
    const whole = await text(clone, TABLE);
    await page.locator('[data-tw="problems"]').first().click();
    for (const [what, broken, says] of [
      ['empty', '', `${TABLE} cannot be read. It is empty.`],
      [
        'cut short',
        whole.slice(0, whole.indexOf(`{ id: ${TECHNOLOGIES.tags}`) + 40),
        `${TABLE} cannot be read. It is not YAML:`,
      ],
      [
        'with an unknown key',
        whole + 'shape: round\n',
        `${TABLE} cannot be read. The file has the key "shape", which its form does not know.`,
      ],
      [
        'with two lines for one row',
        whole.replace(
          `  - { id: ${TECHNOLOGIES['dynamic-tariffs']},`,
          `  - { id: ${TECHNOLOGIES['smart-charging']}, cells: [{ property: ${TECHNOLOGIES.name}, text: "Charging at night" }] }\n  - { id: ${TECHNOLOGIES['dynamic-tariffs']},`,
        ),
        `${TABLE} cannot be read. The row "${TECHNOLOGIES['smart-charging']}" is there twice, on lines 17 and 18; take one of them out.`,
      ],
      [
        'with the markers of a conflict',
        whole.replace('rows:\n', 'rows:\n<<<<<<< HEAD\n=======\n>>>>>>> theirs\n'),
        `${TABLE} holds a conflict that is not resolved.`,
      ],
    ]) {
      assert(broken !== whole, `The file that is ${what} is the file as it was.`);
      await put(clone, TABLE, broken);
      const line = problems(page).filter({ hasText: says });
      await line.waitFor({ timeout: SHOWS }).catch(async () => {
        throw new Error(
          `No row in the Problems for a table ${what} within ${SHOWS} ms: ${await problems(page).allInnerTexts()}`,
        );
      });
      /* no table is drawn from a part of the file: where the table was, the file shows by its name, as its text */
      await page.locator('#doc .km-sheet').waitFor({ state: 'detached', timeout: SHOWS });
      await page.locator('#tabs .on', { hasText: 'technologies.adp' }).waitFor({ timeout: SHOWS });
      await row(page, 'technologies.adp').waitFor();
      equal(await row(page, 'Technologies').count(), 0, `how many tables the Explorer names for a file ${what}`);
      /* the Problems open the file as text, where it is put right */
      await line.locator('.btn.act', { hasText: 'Open as Text' }).click();
      await page.locator('#doc .code.editing').waitFor();
      equal(await countOf(page, '.km-sheet'), 0, `how many tables show for a file ${what}`);
      await retyped(page, broken, whole);
      await onDisk(clone, TABLE, now => now === whole, 3000);
      await line.waitFor({ state: 'detached', timeout: 3000 });
      equal(status(clone), [], `what git says changed once the file that was ${what} is as it was`);
      /* and the table shows again, under its name, in its tab and in the Explorer */
      await row(page, 'Technologies').waitFor({ timeout: SHOWS });
      await page.locator('#tabs .on', { hasText: 'Technologies' }).waitFor({ timeout: SHOWS });
      await page
        .locator('#doc .km-sheet')
        .waitFor({ timeout: SHOWS })
        .catch(async () => {
          throw new Error(
            `The table that was ${what} does not show within ${SHOWS} ms of its repair. Its tab shows: ${(await page.locator('#doc').innerText()).slice(0, 200)}`,
          );
        });
      await rowsShow(page, 8);
    }
  } finally {
    await program.stop();
  }
});

await test('from outside: a line added in a terminal shows in the open table within two seconds, and a new table added to a level makes one file', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await charging(another, errors);
  try {
    await openTool(page, 'Technologies');
    await rowsShow(page, 8);
    /* from here on it is watched whether the table is ever gone from the document area */
    await page.evaluate(() => {
      window.blank = 0;
      new MutationObserver(() => {
        if (!document.querySelector('#doc .km-sheet')) {
          window.blank++;
        }
      }).observe(document.querySelector('#doc'), { childList: true, subtree: true });
    });
    const whole = await text(clone, TABLE);
    await put(
      clone,
      TABLE,
      whole + `  - { id: heat-pumps, cells: [{ property: ${TECHNOLOGIES.name}, text: "Heat pumps" }] }\n`,
    );
    await rowsShow(page, 9);
    assert((await shownRows(page)).includes('Heat pumps'), 'A row that was added in a terminal does not show.');
    equal(await sum(page, TECHNOLOGIES.name), 'Count 9', 'what the first column comes to');
    /* and a line that is changed there */
    await put(clone, TABLE, whole.replace('text: "Smart meters"', 'text: "Meters that are read from afar"'));
    await page
      .waitForFunction(
        () =>
          [...document.querySelectorAll('#doc tbody tr .ttl')].some(
            name => name.value === 'Meters that are read from afar',
          ),
        undefined,
        { timeout: SHOWS },
      )
      .catch(async () => {
        equal(await shownRows(page), [], 'the rows after a line was changed in a terminal');
      });
    await rowsShow(page, 8);
    equal(await page.evaluate(() => window.blank), 0, 'how often the table was gone while its file changed');
    clone.git('checkout', '--', TABLE);
    await page
      .waitForFunction(
        () => [...document.querySelectorAll('#doc tbody tr .ttl')].some(name => name.value === 'Smart meters'),
        undefined,
        { timeout: SHOWS },
      )
      .catch(async () => {
        equal(await shownRows(page), [], 'the rows after the file was put back');
      });

    /* A name is being typed in the Properties while a line is added in a terminal: the table shows the line, and the
       field is not taken away under the one who types. It keeps the focus and what was typed, and the name is taken
       when Enter is pressed and not before. */
    await mark(page, `p.${TECHNOLOGIES.since}`).click();
    await properties(page);
    await page.locator('.pg-head', { hasText: /Since\s*Property/ }).waitFor({ timeout: SHOWS });
    await field(page, 'Name').fill('First seen');
    await put(
      clone,
      TABLE,
      whole + `  - { id: heat-pumps, cells: [{ property: ${TECHNOLOGIES.name}, text: "Heat pumps" }] }\n`,
    );
    await rowsShow(page, 9);
    equal(
      await field(page, 'Name').evaluate(input => [input.value, document.activeElement === input]),
      ['First seen', true],
      'what the field somebody types in holds, and whether it has the focus, after a change from outside',
    );
    equal(
      [await columns(page), (await text(clone, TABLE)).includes('First seen')],
      ['Name,Maturity,Tags,Since,In the strategy,Owner,Shown in', false],
      'the columns, and whether the file has the name, while the name is typed',
    );
    await field(page, 'Name').press('Enter');
    await page.locator('#doc thead th:text-is("First seen")').waitFor();
    await onDisk(clone, TABLE, now => now.includes('name: "First seen"'));
    await carriedOut(program);
    clone.git('checkout', '--', TABLE);
    await page.locator('#doc thead th:text-is("Since")').waitFor();
    await rowsShow(page, 8);

    /* a new table: one file, in the form, and one line more in the .adp of its level */
    await row(page, 'Knowledge').click({ button: 'right' });
    await chooseNew(page, 'Knowledge table');
    await typed(page, 'Suppliers');
    await page.keyboard.press('Enter');
    await row(page, 'Suppliers').waitFor();
    const file = `${KNOWLEDGE}/suppliers.adp`;
    const made = await onDisk(clone, file, now => now.includes('rows:'));
    equal(status(clone), [` M ${KNOWLEDGE}/.adp`, `?? ${file}`], 'what git says changed after a table was added');
    const entered = changedLines(clone, `${KNOWLEDGE}/.adp`);
    assert(
      entered.length === 1 && /^\+ {2}- \{ id: [0-9a-z]{25}, file: suppliers\.adp \}$/.test(entered[0]),
      `A new table changes the .adp of its level by ${JSON.stringify(entered)}.`,
    );
    const id = /id: ([0-9a-z]{25})/.exec(entered[0])[1];
    equal(
      made.split('\n').slice(0, 3),
      [`id: ${id}`, 'name: "Suppliers"', 'kind: adp/knowledge-designer@0.0.1'],
      'the first lines of the file of a new table',
    );
    /* it opens with the table tool, with what a new table starts with */
    await openTool(page, 'Suppliers');
    await page.locator('#doc .km-sheet').waitFor();
    equal(await columns(page), 'Name,Type,Tags,Since,Settled,Follows from', 'the columns of a new table');
    equal(await views(page), 'All,Open', 'the views of a new table');
    /* The table that was just made takes a change, and so does a table that was given another name while it is open:
       a rename writes the name in the table's own file, which keeps its name on disk (Peter, 2026-12-15), and what the
       page holds of the file is the file as it is afterwards. The row that is added is named at once, as its name is the field that is typed in. */
    const lines = async path => (await text(clone, path)).split('\n').length;
    const had = await lines(file);
    await page.locator('#doc #km-row').click();
    await page
      .locator('#doc tbody tr[data-el] input.ttl:focus')
      .waitFor({ timeout: SHOWS })
      .catch(async () => {
        throw new Error(
          `A row that was added to a new table is not there with its name to type in: ${(await page.locator('.toast, [data-panel="problems"] .prb > button').allInnerTexts()).join(' ')}`,
        );
      });
    await page.keyboard.type('Grid operator');
    await page.keyboard.press('Enter');
    await onDisk(clone, file, now => /cells: \[\{ property: [0-9a-z]{25}, text: "Grid operator" \}\] \}\n$/.test(now));
    equal(await lines(file), had + 1, 'how many lines the file of a new table has after a row was added and named');
    await row(page, 'Suppliers').click();
    await page.keyboard.press('F2');
    await typed(page, 'Vendors');
    await page.keyboard.press('Enter');
    await row(page, 'Vendors').waitFor();
    const renamed = file;
    await onDisk(clone, renamed, now => now.includes('name: "Vendors"'));
    await page.locator('#tabs .on', { hasText: 'Vendors' }).waitFor();
    await page.locator('#doc #km-row').click();
    await onDisk(clone, renamed, now => now.split('\n').length === had + 2, SHOWS).catch(async error => {
      throw new Error(
        `A table that was renamed takes no row: ${(await page.locator('.toast, [data-panel="problems"] .prb > button').allInnerTexts()).join(' ')} ${error.message}`,
      );
    });
  } finally {
    await program.stop();
  }
});

/* a table of so many rows as its file holds it, with a property of each of five types */
const LARGE = `${KNOWLEDGE}/large.adp`;
const LARGE_ID = 'large0000000000000000000a';
const largeTable = rows =>
  [
    `id: ${LARGE_ID}`,
    'name: "Large"',
    'kind: adp/knowledge-designer@0.0.1',
    'properties:',
    '  - { id: name, name: "Name", type: text, title: true }',
    '  - { id: sort, name: "Sort", type: selection, options: [{ id: a, name: "A", colour: blue }, { id: b, name: "B", colour: green }, { id: c, name: "C" }] }',
    '  - { id: size, name: "Size", type: number }',
    '  - { id: done, name: "Done", type: checkbox }',
    '  - { id: day, name: "Day", type: date }',
    'views:',
    '  - { id: all, name: "All", columns: [{ property: name, calculate: count-all }, { property: sort }, { property: size, calculate: sum }] }',
    'rows:',
    ...Array.from(
      { length: rows },
      (_, at) =>
        `  - { id: r${at + 1}, cells: [{ property: name, text: "Row ${at + 1}" }, { property: sort, option: ${'abc'[at % 3]} }, { property: size, number: ${at % 10} }${at % 2 ? ', { property: done, checked: true }' : ''}, { property: day, date: "2026-${String((at % 12) + 1).padStart(2, '0')}-15" }] }`,
    ),
    '',
  ].join('\n');

await test('two thousand: a table of two thousand rows opens, is scrolled to its end and takes a change of a cell while a call that reads the hierarchy is answered, and its file differs in one line', async ({
  another,
  errors,
}) => {
  const ROWS = 2000;
  const program = await startProgram();
  try {
    /* the table is a file of the clone, entered in its level and committed, before the project is opened */
    const clone = await cloneOfExample(program.home, 'smart-charging-strategy');
    await put(clone, LARGE, largeTable(ROWS));
    const level = await text(clone, `${KNOWLEDGE}/.adp`);
    const entered = level.replace(
      /( {2}- \{ id: \w+, file: risks\.adp \}\n)/,
      `$1  - { id: ${LARGE_ID}, file: large.adp }\n`,
    );
    assert(entered !== level, 'The level of the tables has no line for the table of the risks to enter one after.');
    await put(clone, `${KNOWLEDGE}/.adp`, entered);
    clone.git('add', '--all');
    clone.git('commit', '--quiet', '-m', 'A large table');
    const page = await newPage(await another(), errors);
    await inIde(page, program, clone.folder);
    await expand(page, 'Smart Charging Strategy');
    await expand(page, 'Knowledge');
    const took = {};
    const within = (what, started) => {
      took[what] = Date.now() - started;
      assert(took[what] <= SHOWS, `${what} took ${took[what]} ms, longer than ${SHOWS} ms.`);
    };

    /* it opens: its first rows show, and what its columns come to is of all its rows */
    let started = Date.now();
    await openTool(page, 'Large');
    await page.locator('#doc [data-el="r.r1"]').waitFor();
    within('opening it', started);
    equal(
      [
        await sum(page, 'name'),
        await sum(page, 'size'),
        await page.locator('#doc .km-sheet').getAttribute('aria-rowcount'),
      ],
      [`Count ${ROWS}`, `Sum ${(ROWS / 10) * 45}`, String(ROWS)],
      'what the columns of the large table come to, and how many rows it says it has',
    );
    /* the rows in sight are drawn, and some beyond them: far fewer than the table has */
    const drawn = await countOf(page, 'tbody tr[data-el]');
    assert(drawn >= 20 && drawn <= 200, `${drawn} of the ${ROWS} rows are drawn when the table opens.`);
    equal(await countOf(page, '[data-el="r.r2000"]'), 0, 'whether the last row is drawn before it is scrolled to');

    /* from here on it is measured how long the page does not answer at a stretch */
    await page.evaluate(() => {
      window.longest = 0;
      let last = performance.now();
      const tick = now => {
        window.longest = Math.max(window.longest, now - last);
        last = now;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });

    /* it is scrolled to its end: the last rows are drawn, and the first ones no longer */
    started = Date.now();
    await page.locator('#doc .tool .scroll').evaluate(sheet => (sheet.scrollTop = sheet.scrollHeight));
    await page.locator('#doc [data-el="r.r2000"]').waitFor();
    within('scrolling to its end', started);
    equal(await countOf(page, '[data-el="r.r1"]'), 0, 'whether the first row is still drawn at the end of the table');
    assert(
      (await countOf(page, 'tbody tr[data-el]')) <= 200,
      `${await countOf(page, 'tbody tr[data-el]')} rows are drawn at the end of the table.`,
    );
    /* the last row is in sight there, over what is under the rows */
    const [last, under] = [
      await page.locator('#doc [data-el="r.r2000"]').boundingBox(),
      await page.locator('#doc tfoot tr').first().boundingBox(),
    ];
    assert(
      last.y + last.height <= under.y + 1,
      'The last row is under the line for a new row at the end of the table.',
    );

    /* a cell of the last row is changed, and at once a level of the Explorer that was not read yet is opened, which
       is a call that reads the hierarchy: both are answered */
    const cell = page.locator('#doc [data-el="r.r2000"] .ttl');
    await cell.fill('Changed');
    started = Date.now();
    await cell.press('Enter');
    await expand(page, 'Explore');
    await row(page, 'Congestion dynamics').waitFor({ timeout: SHOWS });
    within('reading the hierarchy while a cell is changed', started);
    await onDisk(clone, LARGE, now => now.includes('text: "Changed"'), SHOWS);
    within('changing a cell', started);
    /* the row is still in sight, with what was typed, and the file differs in its line */
    await page
      .waitForFunction(() => document.querySelector('#doc [data-el="r.r2000"] .ttl')?.value === 'Changed', undefined, {
        timeout: SHOWS,
      })
      .catch(async () => {
        equal(await cell.inputValue(), 'Changed', 'the cell that was changed');
      });
    within('showing the change', started);
    await carriedOut(program);
    const lines = changedLines(clone, LARGE);
    equal(
      [lines.length, lines[0]?.replace('"Row 2000"', '"Changed"').slice(1), status(clone)],
      [2, lines[1]?.slice(1), [` M ${LARGE}`]],
      'the lines of the file that differ after a cell was changed, and what git says changed',
    );
    /* and Undo takes it back */
    await page
      .locator('#doc .km-sheet')
      .click({ position: { x: 5, y: 5 } })
      .catch(() => undefined);
    await page.keyboard.press('Control+z');
    await onDisk(clone, LARGE, now => !now.includes('text: "Changed"'), SHOWS);
    equal(status(clone), [], 'what git says changed after Undo');

    took['the longest the page did not answer'] = Math.round(await page.evaluate(() => window.longest));
    assert(
      took['the longest the page did not answer'] <= SOON,
      `The page did not answer for ${took['the longest the page did not answer']} ms at a stretch.`,
    );
    console.log(
      '      ' +
        Object.entries(took)
          .map(([what, ms]) => `${what} ${ms} ms`)
          .join(', '),
    );
  } finally {
    await program.stop();
  }
});

await test('columns: every gesture of the header of a column, of a new property, of a change of type and of the panel of the options leaves in the file what the definition of the designer says, and each gesture is one step of Undo', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await charging(another, errors);
  const RISKS = `${KNOWLEDGE}/risks.adp`;
  try {
    await openTool(page, 'Risks');
    await rowsShow(page, 4);
    const was = await text(clone, RISKS);
    const { gestures } = await columnsOfRisks(page, { read: async () => parse(await text(clone, RISKS)) });
    /* what was done is the file of the table and no other */
    equal(status(clone), [` M ${RISKS}`], 'what git says changed after the columns of a table were worked with');
    /* each gesture was a command of its own: taken back as often as there were gestures, the file is as it was, and
       not before */
    assert(gestures > 35, `Only ${gestures} gestures were made.`);
    for (let times = 1; times < gestures; times++) {
      await page.keyboard.press('Control+z');
    }
    /* the presses are carried out one after the other, which takes a busy computer longer than one command does */
    await carriedOut(program, 20_000);
    assert(
      (await text(clone, RISKS)) !== was,
      'The file is as it was one Undo before every gesture was taken back: a gesture was more than one step.',
    );
    await page.keyboard.press('Control+z');
    await onDisk(clone, RISKS, now => now === was, 20_000);
    equal(status(clone), [], 'what git says changed after every gesture was taken back');
  } finally {
    await program.stop();
  }
});

await test('rows and cells: every gesture on a cell of every type, of the keys of the sheet, of the rows that are selected, of a row that is moved, of the lines for a new row and of the calculations leaves in the file what the definition of the designer says, and each gesture is one step of Undo', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await charging(another, errors);
  try {
    /* the table gets a property of a date and a time and one of a time in a terminal: the example has neither, and
       no type that is offered for a new property is one */
    const had = await text(clone, TABLE);
    const shown = `  - { id: ${TECHNOLOGIES.shown}, name: "Shown in", type: relation, target: project, limit: one }\n`;
    assert(had.includes(shown), 'The table of the technologies has no property "Shown in" to add one after.');
    await put(
      clone,
      TABLE,
      had.replace(
        shown,
        shown + '  - { id: when, name: "When", type: dateTime }\n  - { id: at, name: "At", type: time }\n',
      ),
    );
    clone.git('commit', '--quiet', '--all', '-m', 'When and at what time');
    await openTool(page, 'Technologies');
    await rowsShow(page, 8);
    await page.locator('#doc thead th:text-is("At")').waitFor({ timeout: SHOWS });
    const was = await text(clone, TABLE);
    const { gestures } = await rowsOfTechnologies(page, {
      read: async () => parse(await text(clone, TABLE)),
      moments: true,
    });
    /* what was done is the file of the table and no other */
    equal(status(clone), [` M ${TABLE}`], 'what git says changed after the rows of a table were worked with');
    /* each gesture was a command of its own: taken back as often as there were gestures, the file is as it was, and
       not before */
    assert(gestures > 35, `Only ${gestures} gestures were made.`);
    for (let times = 1; times < gestures; times++) {
      await page.keyboard.press('Control+z');
    }
    /* the presses are carried out one after the other, which takes a busy computer longer than one command does */
    await carriedOut(program, 20_000);
    assert(
      (await text(clone, TABLE)) !== was,
      'The file is as it was one Undo before every gesture was taken back: a gesture was more than one step.',
    );
    await page.keyboard.press('Control+z');
    await onDisk(clone, TABLE, now => now === was, 20_000);
    equal(status(clone), [], 'what git says changed after every gesture was taken back');
  } finally {
    await program.stop();
  }
});

await test('right after an Undo: a box that is ticked the moment an Undo was asked for is written on what the Undo left, and is not refused as written on a file that changed', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await charging(another, errors);
  try {
    await openTool(page, 'Technologies');
    await rowsShow(page, 8);
    const was = await text(clone, TABLE);
    const box = id => page.locator(`#doc tbody tr[data-el="r.${id}"] [data-c="${TECHNOLOGIES.chosen}"]`);
    const chosen = async id =>
      !!parse(await text(clone, TABLE))
        .rows.find(row => row.id === id)
        ?.cells?.find(cell => cell.property === TECHNOLOGIES.chosen)?.checked;
    /* The boxes row by row, as the file holds them and as the page shows them. A tick that is not in the file was
       seen three times on the build machine and never where it could be looked at, so the test says where it went:
       whether the page shows it, whether another row got it, and whether it is there three seconds later. */
    const boxes = async () => ({
      file: parse(await text(clone, TABLE)).rows.map(
        row => `${row.id}: ${!!row.cells?.find(cell => cell.property === TECHNOLOGIES.chosen)?.checked}`,
      ),
      page: await page.evaluate(
        chosen =>
          [...document.querySelectorAll('#doc tbody tr')].map(
            row => `${row.dataset.el}: ${row.querySelector(`[data-c="${chosen}"]`)?.checked}`,
          ),
        TECHNOLOGIES.chosen,
      ),
    });
    const holds = async (id, is, what) => {
      const until = Date.now() + SOON;
      while ((await chosen(id)) !== is) {
        if (Date.now() >= until) {
          const says = JSON.stringify(
            await page.locator('.toast, [data-panel="problems"] .prb > button').allInnerTexts(),
          );
          const then = JSON.stringify(await boxes());
          await new Promise(next => setTimeout(next, 3000));
          assert(
            false,
            `${what} is not in the file within ${SOON} ms. The page says: ${says}. The boxes then: ${then}. Three seconds later: ${JSON.stringify(await boxes())}`,
          );
        }
        await new Promise(next => setTimeout(next, 25));
      }
    };
    const [first, second] = [TECHNOLOGIES.hydrogen, TECHNOLOGIES.batteries];
    const ticked = await chosen(second);
    for (let round = 1; round <= 10; round++) {
      const before = await chosen(first);
      /* a box is ticked as the other of what it shows: the page shows what the file holds before it is pressed */
      for (const [id, is] of [
        [first, before],
        [second, await chosen(second)],
      ]) {
        await page.waitForFunction(
          ([selector, checked]) => document.querySelector(selector)?.checked === checked,
          [`#doc tbody tr[data-el="r.${id}"] [data-c="${TECHNOLOGIES.chosen}"]`, is],
          { timeout: SHOWS },
        );
      }
      await box(first).click();
      await holds(first, !before, `Round ${round}: the box of the first row`);
      /* Undo, and without waiting for anything the box of another row: the file is read again after the Undo was
         answered, and the tick is made on what was read then */
      await page.evaluate(() => document.activeElement?.blur?.());
      await page.keyboard.press('Control+z');
      await box(second).click();
      await holds(second, round % 2 ? !ticked : ticked, `Round ${round}: the box that was ticked right after an Undo`);
      await holds(first, before, `Round ${round}: the Undo of the first box`);
      equal(
        (await page.locator('.toast, [data-panel="problems"] .prb > button').allInnerTexts()).filter(says =>
          /changed on disk|Nothing was written/.test(says),
        ),
        [],
        `what the page says was refused in round ${round}`,
      );
    }
    /* ten ticks of the second box leave it as it was, and the file with it */
    await onDisk(clone, TABLE, now => now === was, 3000);
  } finally {
    await program.stop();
  }
});

await test('relations: a row made from a cell is one line in each of the two files and one step of Undo, and a new relation, a relation that is edited, rows deleted that others relate to, a related row that is gone and the rows nested under their parents leave in the files what the definition of the designer says', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await charging(another, errors);
  const [RISKS, MILESTONES] = [`${KNOWLEDGE}/risks.adp`, `${KNOWLEDGE}/milestones.adp`];
  try {
    await openTool(page, 'Risks');
    await rowsShow(page, 4);
    const was = [await text(clone, RISKS), await text(clone, MILESTONES)];
    const { gestures } = await relationsOfRisks(page, {
      read: async () => ({ risks: parse(await text(clone, RISKS)), milestones: parse(await text(clone, MILESTONES)) }),
      step: async name => {
        await carriedOut(program);
        if (name === 'unmade') {
          /* one Undo leaves the clone as it was */
          equal(status(clone), [], 'what git says changed after the row made from a cell was taken back');
          return;
        }
        /* the row made from a cell is the two tables' files, each with one line: the line of the new row in the
           one, and the line of the row whose cell names it in the other */
        equal(
          status(clone),
          [` M ${MILESTONES}`, ` M ${RISKS}`],
          'what git says changed after a row was made from a cell',
        );
        const [there, here] = [changedLines(clone, MILESTONES), changedLines(clone, RISKS)];
        assert(
          there.length === 1 && there[0].startsWith('+  - { id: ') && there[0].includes('Charging hubs open'),
          `The file of the other table differs in more than the line of the new row: ${JSON.stringify(there)}`,
        );
        assert(
          here.length === 2 &&
            here[0].startsWith(`-  - { id: ${RISK_IDS.hype},`) &&
            here[1].startsWith(`+  - { id: ${RISK_IDS.hype},`),
          `The file of the table differs in more than the line of the row: ${JSON.stringify(here)}`,
        );
      },
    });
    /* what was done is the files of the two tables and no other */
    equal(
      status(clone),
      [` M ${MILESTONES}`, ` M ${RISKS}`],
      'what git says changed after the relations were worked with',
    );
    /* each gesture was a command of its own: taken back as often as there were gestures, the files are as they were,
       and not before */
    assert(gestures > 10, `Only ${gestures} gestures were made.`);
    for (let times = 1; times < gestures; times++) {
      await page.keyboard.press('Control+z');
    }
    await carriedOut(program);
    assert(
      (await text(clone, RISKS)) !== was[0] || (await text(clone, MILESTONES)) !== was[1],
      'The files are as they were one Undo before every gesture was taken back: a gesture was more than one step.',
    );
    await page.keyboard.press('Control+z');
    await onDisk(clone, RISKS, now => now === was[0], 3000);
    await onDisk(clone, MILESTONES, now => now === was[1], 3000);
    equal(status(clone), [], 'what git says changed after every gesture was taken back');
  } finally {
    await program.stop();
  }
});

await test('a table of before: its links read as relations, and the first time it is opened it is written as relations that name what they hold by their ids', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await charging(another, errors);
  try {
    /* the table as it was written while a link was a type of its own */
    const now = await text(clone, TABLE);
    const shown = TECHNOLOGIES.shown;
    const before = now
      .replace(`name: "Shown in", type: relation, target: project, limit: one }`, `name: "Shown in", type: link }`)
      .replace(
        new RegExp(`\\{ property: ${shown}, rows: \\[\\{ row: ([0-9a-z]+) \\}\\] \\}`, 'g'),
        `{ property: ${shown}, item: $1 }`,
      );
    assert(
      before !== now && before.includes('type: link') && before.includes('item: '),
      'The table of before is not made.',
    );
    await put(clone, TABLE, before);
    clone.git('commit', '--quiet', '--all', '-m', 'A table of before');
    await openTool(page, 'Technologies');
    await rowsShow(page, 8);
    await onDisk(clone, TABLE, written => written === now, 5000).catch(async () => {
      equal(await text(clone, TABLE), now, 'the table of before once it was opened');
    });
    /* the items it names still show as what leads to them */
    assert(
      (await page.locator(`#doc tbody [data-c="${shown}"] .kl`).count()) > 0,
      'The items a relation of before names do not show.',
    );
  } finally {
    await program.stop();
  }
});

await test('read-only: a table whose file is read-only on disk shows, says so in the Properties and is locked', async ({
  another,
  errors,
}) => {
  const program = await startProgram();
  const clone = await cloneOfExample(program.home, 'smart-charging-strategy');
  /* somebody marked the file as read-only before the project was opened */
  await chmod(join(clone.folder, TABLE), 0o444);
  const was = await text(clone, TABLE);
  const page = await newPage(await another(), errors);
  await inIde(page, program, clone.folder);
  try {
    await expand(page, 'Smart Charging Strategy');
    await expand(page, 'Knowledge');
    await openTool(page, 'Technologies');
    await rowsShow(page, 8);
    equal(await problems(page).count(), 0, 'how many errors a read-only table is');
    const sheet = await properties(page);
    await sheet
      .locator('.pg-row, tr, div', { hasText: /^Access\s*Read-only on disk$/ })
      .first()
      .waitFor();
    /* nothing of it is changed: no row and no view is added, and its cells and the fields of a property are locked */
    equal(
      [await countOf(page, '#km-row'), await countOf(page, '#km-view')],
      [0, 0],
      'how many ways to add a read-only table offers',
    );
    equal(
      await page
        .locator(`#doc [data-el="r.${TECHNOLOGIES['smart-meters']}"] [data-c="${TECHNOLOGIES.since}"]`)
        .isDisabled(),
      true,
      'whether a cell of a read-only table is locked',
    );
    /* its views are looked at and it is searched, and none of the controls that change a view is there: no settings,
       no menu of a tab, and no × on what the bar says. The view it shows is of the window, and not written. */
    await mark(page, 'v.1').click();
    await page.locator('#doc .km-view.on[data-el="v.1"]').waitFor();
    await rowsShow(page, 4);
    equal(
      (await page.locator('#doc .km-views .chip').allInnerTexts()).map(words => words.trim()),
      ['In the strategy is checked', 'Since'],
      'what the bar of a read-only table says of its view',
    );
    await mark(page, 'v.1').click();
    equal(
      [
        await countOf(page, '#km-settings'),
        await countOf(page, '.fb-x'),
        await countOf(page, '.fb-item'),
        await countOf(page, '.km-editor'),
        await page.locator('body > .menu').count(),
      ],
      [0, 0, 0, 0, 0],
      'how many controls that change a view a read-only table has',
    );
    await page.locator('#doc #km-find').click();
    await page.keyboard.type('meter');
    await rowsShow(page, 1);
    await page.keyboard.press('Escape');
    await rowsShow(page, 4);
    await mark(page, `p.${TECHNOLOGIES.since}`).click();
    await properties(page);
    equal(await field(page, 'Name').isDisabled(), true, 'whether the name of a property is locked');
    /* a press on a header picks its property and opens no menu, and no column is made narrower or added */
    equal(
      [
        await page.locator('body > .menu').count(),
        await countOf(page, '.km-size'),
        await countOf(page, '.km-add'),
        await countOf(page, '#km-property'),
        await countOf(page, '.km-opt'),
      ],
      [0, 0, 0, 0, 0],
      'how many controls that change a column a read-only table has',
    );
    /* and none of what changes a row or a cell is there: no handle and no box of a row, no box of the header, no line
       for a new row and no bar of a selection; a cell that opens a list opens none, with the pointer and with the
       keys, and the line of the calculations says what the columns come to and offers no other */
    equal(
      [
        await countOf(page, '.km-handle'),
        await countOf(page, '.km-tick'),
        await countOf(page, 'tr.km-new'),
        await countOf(page, '.km-selected'),
      ],
      [0, 0, 0, 0],
      'how many controls that change a row a read-only table has',
    );
    /* they say that they are disabled, and are pressed all the same */
    await page
      .locator(`#doc [data-el="r.${TECHNOLOGIES['smart-meters']}"] [data-c="${TECHNOLOGIES.tags}"]`)
      .click({ force: true });
    /* beside the row a relation names, which leads to that row as ever */
    const owner = page.locator(
      `#doc [data-el="r.${TECHNOLOGIES['smart-meters']}"] td[data-col="${TECHNOLOGIES.owner}"]`,
    );
    await owner.click({ force: true, position: { x: (await owner.boundingBox()).width - 3, y: 3 } });
    await page
      .locator(`#doc [data-el="r.${TECHNOLOGIES['smart-meters']}"] td[data-col="${TECHNOLOGIES.maturity}"]`)
      .focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Shift+Enter');
    await page.keyboard.press('Delete');
    await page.locator(`#doc tfoot td[data-sum="${TECHNOLOGIES.since}"]`).click();
    equal(
      [
        await page.locator('body > .km-choose').count(),
        await page.locator('body > .menu').count(),
        await countOf(page, 'tfoot td[role="button"]'),
        await countOf(page, '.km-ask'),
        await sum(page, TECHNOLOGIES.name),
      ],
      [0, 0, 0, 0, 'Count 4'],
      'how many lists and menus a read-only table opens, and what its first column comes to',
    );
    await rowsShow(page, 4);
    equal(await text(clone, TABLE), was, 'the file of a read-only table');
    equal(status(clone), [], 'what git says changed after a read-only table was looked at');
  } finally {
    await chmod(join(clone.folder, TABLE), 0o644);
    await program.stop();
  }
});

await browser.close();
process.exit(done('tests of the knowledge tables of a clone in a browser'));
