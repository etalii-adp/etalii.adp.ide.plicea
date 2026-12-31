/* The relations between knowledge tables as a person works with them (spec 098, user story 5): a row is made in
   another table from a cell and related there in one step, a related row leads to its table with the row selected, a
   new relation asks its table and how many rows a cell holds, rows that rows of other tables relate to are deleted
   after it was said how many do, a related row that is gone shows as not found, and a view grouped by the parent
   relation nests its rows, each parent with a fold. The same walk is made in the online version (test/e2e/run.mjs) and on
   a clone (test/e2e/tables.mjs), where what each gesture leaves in the two files is compared with what the definition
   of the designer says (definitions/designers/knowledge.md, "Relations and the steps that write two files"). */
import { row } from './page.mjs';
import { MILESTONES as MILESTONE, RISKS as RISK } from './example-ids.mjs';
import { walker } from './table-walk.mjs';

const RISKS = 'Risks';
const MILESTONES = 'Milestones';
const MADE = 'Charging hubs open';

/* Walks user story 5 on the Risks and the Milestones of the Smart Charging Strategy example. Risks shows in "All
   risks" when it starts. read gives the two tables as their files hold them, { risks, milestones }, where they are
   files. step is told when the row was made from a cell ('made') and when that was taken back ('unmade'). It answers
   how many steps of Undo the gestures were. */
export async function relationsOfRisks(page, { read, step = () => Promise.resolve() }) {
  let gestures = 0;
  const { tool, fail, shows, leaves, rows, columns, menuLines, choose, undo } = walker(page, {
    read,
    undone: () => gestures--,
  });
  const line = id => tool.locator(`tbody tr[data-el="r.${id}"]`);
  const field = (id, property) => line(id).locator(`[data-c="${property}"]`);
  const head = id => tool.locator(`thead th[data-el="p.${id}"]`);
  const menuOf = async id => {
    await head(id).click();
    await page.locator('body > .menu').waitFor();
  };
  const closeMenu = async () => {
    await page.keyboard.press('Escape');
    await page.locator('body > .menu').waitFor({ state: 'detached' });
  };
  /* another table of the project shows, by its tab or from the Explorer */
  const table = async name => {
    const tab = page.locator('#tabs .tab', { hasText: name });
    if (await tab.count()) {
      await tab.click();
    } else {
      await row(page, name).dblclick();
    }
    await page.locator('#tabs .on', { hasText: name }).waitFor();
    await tool.locator('.km-sheet').waitFor();
  };
  /* the rows a cell of a relation names, by their titles, and the ones it shows as not found */
  const related = async (id, property) =>
    (await field(id, property).locator('.km-rel:not(.km-lost)').allInnerTexts()).map(title => title.trim());
  const lost = (id, property) =>
    field(id, property)
      .locator('.km-lost')
      .evaluateAll(marks => marks.map(mark => [mark.dataset.lost, mark.title]));
  /* the titles of the rows a table shows, in their order */
  const titles = () => tool.locator('tbody tr[data-el] .ttl').evaluateAll(fields => fields.map(one => one.value));
  /* the list a cell opens */
  const list = page.locator('body > .km-choose');
  const offered = async () =>
    (await list.locator('.mi').allInnerTexts()).map(words => words.replace(/\s+/g, ' ').trim());
  const opened = async what => {
    await list.waitFor().catch(() => fail(`The list of ${what} does not open.`));
    await shows(
      `what has the focus when the list of ${what} opens`,
      () => page.evaluate(() => document.activeElement?.id),
      'km-q',
    );
  };
  /* the list of a cell by the keys, as for a cell that holds rows, where a press may be on a row it names */
  const listOf = async (id, property, what) => {
    await line(id).locator(`td[data-col="${property}"]`).focus();
    await page.keyboard.press('Enter');
    await opened(what);
  };
  const closed = () => list.waitFor({ state: 'detached' });
  const dialog = page.locator('.veil .dlg');
  const refused = why =>
    page
      .locator('.toast, [data-panel="problems"] .prb > button', { hasText: why })
      .waitFor({ state: 'attached', timeout: 3000 });
  /* what a file holds */
  const cell = (of, id, property) => {
    const found = of.rows.find(row => row.id === id)?.cells?.find(one => one.property === property);
    if (!found) {
      return null;
    }
    const { property: _, ...value } = found;
    return value;
  };
  const order = of => of.rows.map(row => row.id);
  const named = (of, name) => of.properties.find(one => one.name === name);
  const view = (of, id) => of.views.find(one => one.id === id);

  /* ---- scenario 3: a title that is no row of the other table, typed in a cell and confirmed, makes the row there
     and relates it here, as one step that one Undo takes back in both tables ---- */
  await shows('the rows a cell of a relation names before one is made', () => related(RISK.hype, RISK.threatens), []);
  await field(RISK.hype, RISK.threatens).click();
  await opened('a relation');
  await shows(
    'what the search of the list of a relation says',
    () => list.locator('#km-q').getAttribute('placeholder'),
    'Search for a row, or type a new one',
  );
  await shows('the rows of the other table the list offers', offered, [
    'Decision to go',
    'Pilot starts',
    'Tariff by the hour approved',
    'Smart by default',
  ]);
  await page.keyboard.type(MADE);
  await shows('the line that makes a row', offered, [`Create ${MADE}`]);
  await page.keyboard.press('Enter');
  gestures++;
  await shows('the rows a cell names after one was made from it', () => related(RISK.hype, RISK.threatens), [MADE]);
  await page.keyboard.press('Escape');
  await closed();
  let made = '';
  await leaves('A title that is no row, typed and confirmed in a cell of a relation', ({ risks, milestones }) => {
    made = milestones.rows.at(-1).id;
    return [
      [order(milestones).length, milestones.rows.at(-1), cell(risks, RISK.hype, RISK.threatens)],
      [5, { id: made, cells: [{ property: MILESTONE.name, text: MADE }] }, { rows: [{ row: made }] }],
    ];
  });
  await step('made');
  /* the row is a row of the other table */
  await table(MILESTONES);
  await shows(
    'the rows of the other table after one was made from a cell',
    async () => (await titles()).includes(MADE),
    true,
  );
  await shows('how many rows the other table has after one was made from a cell', async () => (await rows()).length, 5);
  /* one Undo takes it back in both */
  await undo();
  await shows('how many rows the other table has after one Undo', async () => (await rows()).length, 4);
  await table(RISKS);
  await shows('the rows a cell names after one Undo', () => related(RISK.hype, RISK.threatens), []);
  await leaves('One Undo after a row was made from a cell', ({ risks, milestones }) => [
    [order(milestones), cell(risks, RISK.hype, RISK.threatens)],
    [[MILESTONE.go, MILESTONE.pilot, MILESTONE.tariff, MILESTONE.default], null],
  ]);
  await step('unmade');
  /* and one Redo carries it out in both again */
  await page.evaluate(() => document.activeElement?.blur?.());
  await page.keyboard.press('Control+y');
  gestures++;
  await shows('the rows a cell names after one Redo', () => related(RISK.hype, RISK.threatens), [MADE]);
  await leaves('One Redo after that Undo', ({ risks, milestones }) => [
    [order(milestones), cell(risks, RISK.hype, RISK.threatens)],
    [[MILESTONE.go, MILESTONE.pilot, MILESTONE.tariff, MILESTONE.default, made], { rows: [{ row: made }] }],
  ]);

  /* ---- a related row leads to its table, with the row selected ---- */
  await field(RISK.hype, RISK.threatens).locator('.km-rel .ilk').click();
  await page.locator('#tabs .on', { hasText: MILESTONES }).waitFor();
  await shows(
    'the row that is selected in the table a related row leads to',
    () => tool.locator('tbody tr.on .ttl').evaluateAll(fields => fields.map(one => one.value)),
    [MADE],
  );
  await table(RISKS);

  /* ---- scenario 1: a new relation asks what it names, the rows of this table first, then those of the other tables,
     the items of the other documents and the items of the project; whether a cell holds one or any number; and what
     the rows are shown and searched by; nothing is written before it is confirmed ---- */
  const before = await columns();
  await tool.locator('#km-property').click();
  await dialog.waitFor();
  await dialog.locator('#kp-name').fill('Blocks');
  await shows('what a new property is asked before it is a relation', () => dialog.locator('#kp-table').count(), 0);
  await dialog.locator('#kp-type').selectOption({ label: 'Relation' });
  const targets = async () => (await dialog.locator('#kp-table option').allInnerTexts()).map(name => name.trim());
  await shows(
    'the tables a new relation can name rows of, this table first',
    async () => (await targets()).filter(name => name.startsWith('Rows of')),
    [
      'Rows of this table',
      'Rows of Technologies',
      'Rows of Stakeholders',
      'Rows of Milestones',
      'Rows of Decision log',
    ],
  );
  await shows(
    'what a new relation names after the rows of the tables',
    async () => {
      const all = await targets();
      return [all.slice(5).every(name => name.startsWith('Items of ')), all.at(-1)];
    },
    [true, 'Items of the project'],
  );
  await shows(
    'how many a cell of a new relation can hold',
    async () => (await dialog.locator('#kp-limit option').allInnerTexts()).map(name => name.trim()),
    ['Any number', 'One'],
  );
  /* what the rows are shown by: the title, or a property of the table it names rows of; items by their names */
  const by = async () => (await dialog.locator('#kp-by option').allInnerTexts()).map(name => name.trim());
  await dialog.locator('#kp-table').selectOption({ label: 'Items of the project' });
  await shows(
    'what the items of the project are shown by',
    async () => [await by(), await dialog.locator('#kp-by').isDisabled()],
    [['Name'], true],
  );
  await dialog.locator('#kp-table').selectOption({ label: `Rows of ${MILESTONES}` });
  await shows('what the rows of another table can be shown by', by, [
    'Title',
    'Date',
    'State',
    'Needs',
    'Owner',
    'Comes after',
    'Planned in',
  ]);
  await dialog.locator('#kp-limit').selectOption({ label: 'One' });
  await shows('the columns while a new relation is asked', columns, before);
  await leaves('A new relation that is not confirmed yet', ({ risks }) => [named(risks, 'Blocks'), undefined]);
  await dialog.locator('.btn.pri').click();
  await dialog.waitFor({ state: 'detached' });
  gestures++;
  await shows('the columns after a relation was added', columns, [...before, 'Blocks']);
  let blocks = '';
  await leaves('A new relation that is confirmed', ({ risks, milestones }) => {
    const { id, ...rest } = named(risks, 'Blocks') ?? {};
    blocks = id;
    return [
      [rest, risks.properties.at(-1).id, milestones.properties.length],
      [{ name: 'Blocks', type: 'relation', target: milestones.id, limit: 'one' }, id, 7],
    ];
  });
  blocks ||= (await tool.locator('thead th[data-el]', { hasText: 'Blocks' }).getAttribute('data-el')).slice(2);

  /* a relation that holds one row: the row that is picked takes the place of the one the cell holds */
  await field(RISK.hype, blocks).click();
  await opened('a relation of one row');
  await shows(
    'whether the list of a relation of one row ticks several',
    () => list.getAttribute('aria-multiselectable'),
    'false',
  );
  await page.keyboard.type('Pilot');
  await shows('the rows that hold what is typed, and the line that makes one', offered, [
    'Pilot starts',
    'Create Pilot',
  ]);
  await list.locator(`[data-pick="${MILESTONE.pilot}"]`).click();
  await closed();
  gestures++;
  await shows('the row a cell of one row names', () => related(RISK.hype, blocks), ['Pilot starts']);
  await listOf(RISK.hype, blocks, 'a relation of one row that holds one');
  await list.locator(`[data-pick="${MILESTONE.default}"]`).click();
  await closed();
  gestures++;
  await shows('the row a cell of one row names after another was picked', () => related(RISK.hype, blocks), [
    'Smart by default',
  ]);
  await leaves('A row picked in a relation that holds one', ({ risks }) => [
    cell(risks, RISK.hype, blocks),
    { rows: [{ row: MILESTONE.default }] },
  ]);

  /* ---- the menu of a column: "Edit Relation" on a relation, "Nest Rows by This" on one to the table itself ---- */
  await menuOf(RISK.threatens);
  await shows(
    'what the menu of a relation to another table has of the two',
    async () => (await menuLines()).filter(entry => /relation|Nest/.test(entry)),
    ['Edit Relation'],
  );
  await closeMenu();
  await menuOf(RISK.severity);
  await shows(
    'what the menu of a selection has of the two',
    async () => (await menuLines()).filter(entry => /relation|Nest/.test(entry)),
    [],
  );
  await closeMenu();
  /* "Edit Relation" shows what the relation is, and writes what is changed when it is confirmed */
  await menuOf(blocks);
  await choose('Edit Relation');
  await dialog.waitFor();
  await shows(
    'what "Edit Relation" shows of the relation',
    () =>
      dialog.evaluate(asked =>
        ['#kp-table', '#kp-limit', '#kp-by'].map(id => asked.querySelector(id).selectedOptions[0].textContent.trim()),
      ),
    [`Rows of ${MILESTONES}`, 'One', 'Title'],
  );
  await dialog.locator('#kp-limit').selectOption({ label: 'Any number' });
  await dialog.locator('#kp-by').selectOption({ label: 'State' });
  await leaves('"Edit Relation" that is not confirmed yet', ({ risks }) => [named(risks, 'Blocks').limit, 'one']);
  await dialog.locator('.btn.pri').click();
  await dialog.waitFor({ state: 'detached' });
  gestures++;
  let state = '';
  await leaves('"Edit Relation" that is confirmed', ({ risks, milestones }) => {
    state = milestones.properties.find(one => one.name === 'State')?.id;
    return [
      named(risks, 'Blocks'),
      { id: blocks, name: 'Blocks', type: 'relation', target: milestones.id, shows: state },
    ];
  });
  /* the rows it names show as the property it is shown by says, and are searched by it */
  await shows('the row a relation names, shown by a property', () => related(RISK.hype, blocks), ['Planned']);
  await listOf(RISK.hype, blocks, 'a relation shown by a property');
  await page.keyboard.type('Planned');
  await shows('the rows that are shown by what is typed', async () => (await offered()).includes('Planned'), true);
  await page.keyboard.press('Escape');
  await closed();
  /* the Properties show the relation, which is marked, as it is now */
  if (await page.locator('[data-panel="properties"]').isHidden()) {
    await page.locator('[data-tw="properties"]').click();
  }
  await shows(
    'how many rows a cell holds, as the Properties say it after "Edit Relation"',
    () => page.locator('[data-panel="properties"] select[data-f="A cell holds"]').first().inputValue(),
    '',
  );
  await listOf(RISK.hype, blocks, 'a relation whose limit was taken away');
  await shows(
    'whether the list ticks several after the limit was taken away',
    () => list.getAttribute('aria-multiselectable'),
    'true',
  );
  await page.keyboard.press('Escape');
  await closed();

  /* ---- scenario 4: deleting rows that rows of other tables relate to first says how many do ---- */
  await table(MILESTONES);
  const handle = id => line(id).locator('.km-handle');
  const asks = async says => {
    await dialog
      .waitFor()
      .catch(() => fail('Nothing is asked before rows that rows of other tables relate to are deleted.'));
    await shows(
      'what is said before rows that others relate to are deleted',
      () => dialog.locator('#km-relating').innerText(),
      says,
    );
  };
  await handle(MILESTONE.pilot).click();
  await choose('Delete');
  await asks('1 row of other tables relates to this row. Its cell keeps what it names, and shows it as not found.');
  /* leaving it deletes nothing */
  await dialog.locator('[data-x]').click();
  await dialog.waitFor({ state: 'detached' });
  await shows('how many rows the table has after the question was left', async () => (await rows()).length, 5);
  await leaves('A question before deleting that is left', ({ milestones }) => [order(milestones).length, 5]);
  await handle(MILESTONE.pilot).click();
  await choose('Delete');
  await asks('1 row of other tables relates to this row. Its cell keeps what it names, and shows it as not found.');
  await dialog.locator('.btn.pri').click();
  await dialog.waitFor({ state: 'detached' });
  gestures++;
  await shows('whether the row shows after it was deleted', () => line(MILESTONE.pilot).count(), 0);
  /* the table itself no longer names the row, and the other table is not changed */
  await leaves('Deleting a row that a row of another table relates to', ({ risks, milestones }) => [
    [
      order(milestones),
      cell(milestones, MILESTONE.default, MILESTONE.after),
      cell(risks, RISK['too-few'], RISK.threatens),
    ],
    [
      [MILESTONE.go, MILESTONE.tariff, MILESTONE.default, made],
      { rows: [{ row: MILESTONE.tariff }] },
      { rows: [{ row: MILESTONE.pilot }] },
    ],
  ]);
  /* several rows: every row of another table that relates to one of them counts once */
  await line(MILESTONE.tariff).locator('.km-tick').check();
  await line(MILESTONE.default).locator('.km-tick').check();
  await tool.locator('#km-delete').click();
  await asks('3 rows of other tables relate to these rows. Their cells keep what they name, and show it as not found.');
  await dialog.locator('[data-x]').click();
  await dialog.waitFor({ state: 'detached' });
  await line(MILESTONE.tariff).locator('.km-tick').uncheck();
  await line(MILESTONE.default).locator('.km-tick').uncheck();
  await shows(
    'how many rows the table has after the question about several was left',
    async () => (await rows()).length,
    4,
  );
  /* the Properties ask the same before they remove the row they show */
  await line(MILESTONE.tariff).locator('td.t-title .ttl').click();
  await page.locator('[data-panel="properties"] button', { hasText: 'Remove row' }).click();
  await asks('1 row of other tables relates to this row. Its cell keeps what it names, and shows it as not found.');
  await dialog.locator('[data-x]').click();
  await dialog.waitFor({ state: 'detached' });
  await shows(
    'how many rows the table has after the question of the Properties was left',
    async () => (await rows()).length,
    4,
  );
  /* a row no other table relates to is deleted without a question */
  const others = await rows();
  await tool.locator('#km-row').click();
  gestures++;
  await shows('how many rows the table has after one was added', async () => (await rows()).length, 5);
  const added = (await rows()).find(id => !others.includes(id));
  await handle(added ?? fail('The row that was added is not found.')).click();
  await choose('Delete');
  gestures++;
  await shows('the rows after one nobody relates to was deleted', rows, others);
  await shows('whether anything was asked', () => dialog.count(), 0);

  /* ---- scenario 5: a related row that is gone shows what the cell names, with the mark that it is not found, and
     the value is not removed ---- */
  await table(RISKS);
  await shows('what a cell shows of a related row that is gone', () => lost(RISK['too-few'], RISK.threatens), [
    [MILESTONE.pilot, `Not found in ${MILESTONES}`],
  ]);
  await shows('the rows that cell still leads to', () => related(RISK['too-few'], RISK.threatens), []);
  await leaves('A related row that is gone', ({ risks }) => [
    cell(risks, RISK['too-few'], RISK.threatens),
    { rows: [{ row: MILESTONE.pilot }] },
  ]);

  /* ---- a view grouped by the parent relation nests its rows, each parent with a fold (FR-024) ---- */
  await table(MILESTONES);
  await menuOf(MILESTONE.after);
  await shows(
    'what the menu of a relation to the table itself has of the two',
    async () => (await menuLines()).filter(entry => /relation|Nest/.test(entry)),
    ['Edit Relation', 'Nest Rows by This'],
  );
  await choose('Nest Rows by This');
  gestures++;
  await leaves('"Nest Rows by This"', ({ milestones }) => [
    named(milestones, 'Comes after'),
    { id: MILESTONE.after, name: 'Comes after', type: 'relation', limit: 'one', parent: true },
  ]);
  /* the rows as they nest: each with how deep it is */
  const nested = () =>
    tool
      .locator('tbody tr[data-el]')
      .evaluateAll(lines =>
        lines.map(row => `${row.querySelector('.ttl').value} ${row.getAttribute('aria-level') ?? '-'}`),
      );
  await shows('the rows before the view is grouped by the parent relation', nested, [
    'Decision to go -',
    'Tariff by the hour approved -',
    'Smart by default -',
    `${MADE} -`,
  ]);
  await menuOf(MILESTONE.after);
  await choose('Group');
  gestures++;
  await shows('the rows of a view grouped by the parent relation, under their parents', nested, [
    'Decision to go 1',
    'Tariff by the hour approved 2',
    'Smart by default 3',
    `${MADE} 1`,
  ]);
  await leaves('A view grouped by the parent relation', ({ milestones }) => [
    view(milestones, MILESTONE['all-milestones']).groupBy,
    MILESTONE.after,
  ]);
  await shows('the headings of groups a view that nests has', () => tool.locator('tr.km-group').count(), 0);
  /* a parent has a fold in its title cell, and a row without rows under it has none */
  const folds = () =>
    tool
      .locator('tbody td.t-title [data-fold]')
      .evaluateAll(all => all.map(one => `${one.dataset.fold} ${one.ariaExpanded}`));
  await shows('the folds of the parents', folds, [`${MILESTONE.go} true`, `${MILESTONE.tariff} true`]);
  await tool.locator(`[data-fold="${MILESTONE.go}"]`).click();
  gestures++;
  await shows('the rows after a parent was folded', nested, ['Decision to go 1', `${MADE} 1`]);
  await shows('the folds after a parent was folded', folds, [`${MILESTONE.go} false`]);
  await leaves('A parent that is folded', ({ milestones }) => [
    view(milestones, MILESTONE['all-milestones']).collapsed,
    [MILESTONE.go],
  ]);
  await tool.locator(`[data-fold="${MILESTONE.go}"]`).click();
  gestures++;
  await shows('the rows after the parent was unfolded', nested, [
    'Decision to go 1',
    'Tariff by the hour approved 2',
    'Smart by default 3',
    `${MADE} 1`,
  ]);
  await leaves('A parent that is unfolded', ({ milestones }) => [
    view(milestones, MILESTONE['all-milestones']).collapsed,
    undefined,
  ]);
  /* a row is not put under a row that is under it */
  await listOf(MILESTONE.go, MILESTONE.after, 'the parent relation');
  await list.locator(`[data-pick="${MILESTONE.default}"]`).click();
  await refused('That would put a row under itself.');
  await page.keyboard.press('Escape');
  await closed();
  await leaves('A row that would be under itself', ({ milestones }) => [
    cell(milestones, MILESTONE.go, MILESTONE.after),
    null,
  ]);
  await shows('the rows after that was refused', nested, [
    'Decision to go 1',
    'Tariff by the hour approved 2',
    'Smart by default 3',
    `${MADE} 1`,
  ]);
  return { gestures };
}
