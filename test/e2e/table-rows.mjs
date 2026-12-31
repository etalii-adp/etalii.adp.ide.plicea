/* The rows and cells of a knowledge table as a person works with them in the table itself (spec 098, user story 4):
   a cell of every type is changed in its place by the editor of its type, the keys move through the sheet, rows are
   added at the end, under a row and in a group, selected, set together, deleted and moved, and a calculation is
   chosen under a column. The same walk is made in the online version (test/e2e/run.mjs) and on a clone
   (test/e2e/tables.mjs), where what each gesture leaves in the file is compared with what the definition of the
   designer says (definitions/designers/knowledge.md, "Gestures and operations"). */
import { STAKEHOLDERS, TECHNOLOGIES } from './example-ids.mjs';
import { walker } from './table-walk.mjs';

/* the rows of the Technologies of the example, as its file has them */
const IDS = [
  TECHNOLOGIES['smart-charging'],
  TECHNOLOGIES['dynamic-tariffs'],
  TECHNOLOGIES['smart-meters'],
  TECHNOLOGIES['flexibility-markets'],
  TECHNOLOGIES['vehicle-to-grid'],
  TECHNOLOGIES.batteries,
  TECHNOLOGIES.forecasting,
  TECHNOLOGIES.hydrogen,
];
/* what the calculations of every type are called in the menu under a column, and those of a number after them */
const COUNTS = [
  'Count all',
  'Count values',
  'Count unique values',
  'Count empty',
  'Count not empty',
  'Percent empty',
  'Percent not empty',
];
const NUMBERS = ['Sum', 'Average', 'Median', 'Min', 'Max', 'Range'];

/* Walks user story 4 on the Technologies of the Smart Charging Strategy example, which shows in "All technologies".
   moments says that the table has a property "when" of a date and a time and a property "at" of a time, which no
   table of the example has. It answers how many steps of Undo the gestures were. */
export async function rowsOfTechnologies(page, { read, moments = false }) {
  /* how many steps of Undo the gestures made so far are */
  let gestures = 0;
  const { tool, fail, shows, leaves, rows, headings, columns, menuLines, choose, drag, undo } = walker(page, {
    read,
    undone: () => gestures--,
  });
  const line = id => tool.locator(`tbody tr[data-el="r.${id}"]`);
  /* what a cell is changed with, and the cell itself, which the keys are at */
  const field = (id, property) => line(id).locator(`[data-c="${property}"]`);
  const place = (id, property) => line(id).locator(`td[data-col="${property}"]`);
  /* where the keys are: at a cell, or in what a cell is changed with */
  const at = () =>
    page.evaluate(() => {
      const one = document.activeElement;
      const row = one?.closest('tr')?.dataset.el;
      return one?.tagName === 'TD' ? ['cell', row, one.dataset.col] : ['field', row, one?.dataset.c ?? one?.id];
    });
  const press = key => page.keyboard.press(key);
  /* what a row has for a property in the file: its cell without the property, or nothing */
  const cell = (table, id, property) => {
    const found = table.rows.find(row => row.id === id)?.cells?.find(one => one.property === property);
    if (!found) {
      return null;
    }
    const { property: _, ...value } = found;
    return value;
  };
  const order = table => table.rows.map(row => row.id);
  const property = (table, id) => table.properties.find(one => one.id === id);
  /* the id of an option the walk made, by its name: a new ShortGuid (src/core/platform/ids.ts) */
  const made = (table, id, name) => {
    const option = property(table, id)?.options?.find(one => one.name === name)?.id;
    return /^[0-9a-z]{25}$/.test(option ?? '') ? option : `a ShortGuid for ${name}, not ${option}`;
  };
  const view = table => table.views.find(one => one.id === TECHNOLOGIES['all-technologies']);
  const calculates = (table, id) => view(table).columns.find(one => one.property === id)?.calculate ?? null;
  /* the list a cell opens, the lines it offers and the ones that are ticked */
  const list = page.locator('body > .km-choose');
  const offered = async () =>
    (await list.locator('.mi').allInnerTexts()).map(words => words.replace(/\s+/g, ' ').trim());
  const ticked = () =>
    list.locator('.mi[aria-selected="true"]').evaluateAll(lines => lines.map(one => one.dataset.pick));
  const opened = async what => {
    await list.waitFor();
    await shows(`what has the focus when ${what} opens`, () => page.evaluate(() => document.activeElement?.id), 'km-q');
  };
  const closed = () => list.waitFor({ state: 'detached' });
  const refused = why =>
    page
      .locator('.toast, [data-panel="problems"] .prb > button', { hasText: why })
      .waitFor({ state: 'attached', timeout: 3000 });
  const closeMenu = async () => {
    await press('Escape');
    await page.locator('body > .menu').waitFor({ state: 'detached' });
  };
  /* a line of the menu that a line of the menu opens */
  const inner = name =>
    page.locator('body > .menu > .mi > .menu > .mi', { has: page.locator(`:scope > span:text-is("${name}")`) }).first();
  const selected = async () => ((await tool.locator('#km-count').count()) ? tool.locator('#km-count').innerText() : '');
  /* what the line under the rows says of a column, and what the line of each group says of it */
  const under = id => tool.locator(`tfoot td[data-sum="${id}"]`).innerText();
  const count = selector => tool.locator(selector).count();

  await shows('the rows of the table at first', rows, IDS);
  /* no column of numbers: the first column is the one that names the rows, with a handle and a box in each row and
     a box in its header */
  await shows('the first column', async () => (await columns())[0], 'Name');
  await shows(
    'the handles and the boxes of the rows, and the box of the header',
    async () => [
      await count('tbody tr[data-el] td:first-child .km-handle'),
      await count('tbody tr[data-el] td:first-child .km-tick'),
      await count('thead th:first-child #km-all'),
    ],
    [IDS.length, IDS.length, 1],
  );
  await shows(
    'the roles of the sheet',
    async () => [await count('table[role="grid"]'), await count('tbody tr[role="row"]')],
    [1, IDS.length],
  );

  /* ---- scenario 1: the editor of a cell's type opens over the cell; Enter keeps, Escape leaves it as it was ---- */

  /* a text */
  const name = field(TECHNOLOGIES['smart-meters'], TECHNOLOGIES.name);
  await name.fill('Meters');
  await name.press('Enter');
  gestures++;
  await leaves('A text that is typed over its cell and kept with Enter', table => [
    cell(table, TECHNOLOGIES['smart-meters'], TECHNOLOGIES.name),
    { text: 'Meters' },
  ]);
  await shows('where the keys are after Enter kept a text', at, [
    'cell',
    `r.${TECHNOLOGIES['smart-meters']}`,
    TECHNOLOGIES.name,
  ]);
  await name.fill('Something else');
  await name.press('Escape');
  await shows('a text after Escape', () => name.inputValue(), 'Meters');
  await shows('where the keys are after Escape', at, ['cell', `r.${TECHNOLOGIES['smart-meters']}`, TECHNOLOGIES.name]);
  await leaves('A text that is left with Escape', table => [
    cell(table, TECHNOLOGIES['smart-meters'], TECHNOLOGIES.name),
    { text: 'Meters' },
  ]);

  /* a number: what is no number is refused with the reason, and an empty field is no value */
  const since = field(TECHNOLOGIES['smart-meters'], TECHNOLOGIES.since);
  await since.fill('2010');
  await since.press('Enter');
  gestures++;
  await leaves('A number that is typed over its cell', table => [
    cell(table, TECHNOLOGIES['smart-meters'], TECHNOLOGIES.since),
    { number: 2010 },
  ]);
  await since.fill('soon');
  await since.press('Enter');
  await refused('That is not a number.');
  await shows('a number after something that is none was typed', () => since.inputValue(), '2010');
  await leaves('Something that is no number', table => [
    cell(table, TECHNOLOGIES['smart-meters'], TECHNOLOGIES.since),
    { number: 2010 },
  ]);
  await since.fill('');
  await since.press('Enter');
  gestures++;
  await leaves('A number that is emptied', table => [
    cell(table, TECHNOLOGIES['smart-meters'], TECHNOLOGIES.since),
    null,
  ]);
  await undo();
  await shows('a number after one Undo', () => since.inputValue(), '2010');

  /* a checkbox */
  await field(TECHNOLOGIES.hydrogen, TECHNOLOGIES.chosen).click();
  gestures++;
  await leaves('A box that is ticked', table => [
    cell(table, TECHNOLOGIES.hydrogen, TECHNOLOGIES.chosen),
    { checked: true },
  ]);

  /* a selection: the list of its options, with a search that has the focus */
  const maturity = field(TECHNOLOGIES.batteries, TECHNOLOGIES.maturity);
  await maturity.click();
  await opened('the list of a selection');
  await shows('the lines of the list of a selection', offered, [
    'None',
    'Emerging',
    'At the peak',
    'In the trough',
    'On the slope',
    'Proven',
  ]);
  await page.keyboard.type('prov');
  /* the options that hold what is typed, and the line that makes an option of it; the first is the one Enter takes */
  await shows('the lines that hold what is typed', offered, ['Proven', 'Create prov']);
  await press('Enter');
  await closed();
  gestures++;
  await leaves('An option that is chosen from the list', table => [
    cell(table, TECHNOLOGIES.batteries, TECHNOLOGIES.maturity),
    { option: TECHNOLOGIES.proven },
  ]);
  await shows('where the keys are after an option was chosen', at, [
    'cell',
    `r.${TECHNOLOGIES.batteries}`,
    TECHNOLOGIES.maturity,
  ]);
  /* a name that is no option makes the option and chooses it, in one step */
  await maturity.click();
  await opened('the list of a selection');
  await page.keyboard.type('Retired');
  await shows('the line that makes what is typed', offered, ['Create Retired']);
  await press('Enter');
  await closed();
  gestures++;
  await leaves('A name that is no option, typed and confirmed', table => [
    [property(table, TECHNOLOGIES.maturity).options.at(-1), cell(table, TECHNOLOGIES.batteries, TECHNOLOGIES.maturity)],
    [
      { id: made(table, TECHNOLOGIES.maturity, 'Retired'), name: 'Retired', colour: 'yellow' },
      { option: made(table, TECHNOLOGIES.maturity, 'Retired') },
    ],
  ]);
  await shows(
    'the option a selection shows after it was made',
    () => maturity.evaluate(pick => pick.selectedOptions[0]?.textContent),
    'Retired',
  );
  /* a name that is an option, however it is written, is that option and makes none */
  await maturity.click();
  await opened('the list of a selection');
  await page.keyboard.type('retired');
  await shows('the lines for a name that is an option', offered, ['Retired']);
  /* Escape closes the list and changes nothing */
  await press('Escape');
  await closed();
  await shows('where the keys are after Escape closed a list', at, [
    'cell',
    `r.${TECHNOLOGIES.batteries}`,
    TECHNOLOGIES.maturity,
  ]);
  /* None leaves the cell empty */
  await maturity.click();
  await opened('the list of a selection');
  await list.locator('[data-pick="none"]').click();
  await closed();
  gestures++;
  await leaves('"None" of the list of a selection', table => [
    cell(table, TECHNOLOGIES.batteries, TECHNOLOGIES.maturity),
    null,
  ]);
  await undo();
  await leaves('One Undo after "None"', table => [
    cell(table, TECHNOLOGIES.batteries, TECHNOLOGIES.maturity),
    { option: made(table, TECHNOLOGIES.maturity, 'Retired') },
  ]);
  /* the page shows what Undo left before the next gesture is made: one made on the table as it was is refused */
  await shows(
    'the option a selection shows after one Undo',
    () => maturity.evaluate(pick => pick.selectedOptions[0]?.textContent),
    'Retired',
  );

  /* a multiple selection: the list stays open and ticks what the cell holds */
  await field(TECHNOLOGIES.batteries, TECHNOLOGIES.tags).click();
  await opened('the list of a multiple selection');
  await shows('the options that are ticked', ticked, [TECHNOLOGIES.grid]);
  await list.locator(`[data-pick="${TECHNOLOGIES.market}"]`).click();
  gestures++;
  await leaves('An option that is ticked in the list', table => [
    cell(table, TECHNOLOGIES.batteries, TECHNOLOGIES.tags),
    { options: [{ option: TECHNOLOGIES.grid }, { option: TECHNOLOGIES.market }] },
  ]);
  await shows('the options that are ticked after one more', ticked, [TECHNOLOGIES.grid, TECHNOLOGIES.market]);
  await page.keyboard.type('storage');
  await shows('the line that makes an item', offered, ['Create storage']);
  await press('Enter');
  gestures++;
  await leaves('A name that is no option, typed and confirmed in the list of several', table => [
    [property(table, TECHNOLOGIES.tags).options.at(-1), cell(table, TECHNOLOGIES.batteries, TECHNOLOGIES.tags)],
    [
      { id: made(table, TECHNOLOGIES.tags, 'storage'), name: 'storage', colour: 'teal' },
      {
        options: [
          { option: TECHNOLOGIES.grid },
          { option: TECHNOLOGIES.market },
          { option: made(table, TECHNOLOGIES.tags, 'storage') },
        ],
      },
    ],
  ]);
  await shows('the search after an option was made', () => list.locator('#km-q').inputValue(), '');
  await list.locator(`[data-pick="${TECHNOLOGIES.market}"]`).click();
  gestures++;
  await leaves('An option that is unticked in the list', table => [
    cell(table, TECHNOLOGIES.batteries, TECHNOLOGIES.tags),
    { options: [{ option: TECHNOLOGIES.grid }, { option: made(table, TECHNOLOGIES.tags, 'storage') }] },
  ]);
  await press('Escape');
  await closed();
  await shows(
    'the tags a cell shows',
    async () =>
      (await field(TECHNOLOGIES.batteries, TECHNOLOGIES.tags).locator('.pill').allInnerTexts()).map(tag => tag.trim()),
    ['grid', 'storage'],
  );

  /* a date, in a property that is added for it */
  await tool.locator('#km-property').click();
  const asked = page.locator('.veil .dlg');
  await asked.waitFor();
  await asked.locator('#kp-name').fill('Reviewed');
  await asked.locator('#kp-type').selectOption({ label: 'Date' });
  await asked.locator('.btn.pri').click();
  await asked.waitFor({ state: 'detached' });
  gestures++;
  await leaves('The + after the last header', table => [
    [table.properties.at(-1).name, table.properties.at(-1).type],
    ['Reviewed', 'date'],
  ]);
  /* a new property has a new ShortGuid: that of the column its header names */
  const reviewed = await tool.locator('thead th[data-el^="p."]', { hasText: 'Reviewed' }).getAttribute('data-col');
  if (!/^[0-9a-z]{25}$/.test(reviewed ?? '')) {
    fail(`The new property has the id ${reviewed}, where a ShortGuid was expected.`);
  }
  await field(TECHNOLOGIES.batteries, reviewed).fill('2026-12-24');
  await field(TECHNOLOGIES.batteries, reviewed).press('Enter');
  gestures++;
  await leaves('A date that is entered in its cell', table => [
    cell(table, TECHNOLOGIES.batteries, reviewed),
    { date: '2026-12-24' },
  ]);

  /* a date that is typed, key by key: the browser says at every digit of the year that the field changed, and only the
     whole date is kept, as one step */
  await place(TECHNOLOGIES.batteries, reviewed).focus();
  await press('Enter');
  await page.keyboard.type('11302027', { delay: 60 });
  await leaves('A date that is being typed', table => [
    cell(table, TECHNOLOGIES.batteries, reviewed),
    { date: '2026-12-24' },
  ]);
  await press('Enter');
  gestures++;
  await shows(
    'a date that was typed key by key',
    () => field(TECHNOLOGIES.batteries, reviewed).inputValue(),
    '2027-11-30',
  );
  await leaves('A date that is typed key by key', table => [
    cell(table, TECHNOLOGIES.batteries, reviewed),
    { date: '2027-11-30' },
  ]);
  await undo();
  await leaves('Undo of a date that was typed key by key', table => [
    cell(table, TECHNOLOGIES.batteries, reviewed),
    { date: '2026-12-24' },
  ]);

  /* a date and a time, kept with the offset of this computer where it had none, and a time */
  if (moments) {
    await field(TECHNOLOGIES.batteries, 'when').fill('2026-12-24T09:30');
    await field(TECHNOLOGIES.batteries, 'when').press('Enter');
    gestures++;
    await leaves('A date and a time that is entered in its cell', table => [
      /^2026-12-24T09:30:00(Z|[+-]\d{2}:\d{2})$/.test(cell(table, TECHNOLOGIES.batteries, 'when')?.dateTime ?? ''),
      true,
    ]);
    await field(TECHNOLOGIES.batteries, 'at').fill('09:30');
    await field(TECHNOLOGIES.batteries, 'at').press('Enter');
    gestures++;
    await leaves('A time that is entered in its cell', table => [
      cell(table, TECHNOLOGIES.batteries, 'at'),
      { time: '09:30' },
    ]);
  }

  /* a relation: the rows of the table it names rows of; it holds several, so the list stays open */
  await field(TECHNOLOGIES.hydrogen, TECHNOLOGIES.owner).click();
  await opened('the list of a relation');
  await page.keyboard.type('driv');
  await shows('the rows that hold what is typed, and the line that makes one', offered, ['Drivers', 'Create driv']);
  await press('Enter');
  gestures++;
  await leaves('A row that is ticked in the list of a relation', table => [
    cell(table, TECHNOLOGIES.hydrogen, TECHNOLOGIES.owner),
    { rows: [{ row: STAKEHOLDERS.drivers }] },
  ]);
  await press('Escape');
  await closed();
  await shows(
    'the rows a relation shows',
    async () =>
      (await field(TECHNOLOGIES.hydrogen, TECHNOLOGIES.owner).locator('.km-rel').allInnerTexts()).map(one =>
        one.trim(),
      ),
    ['Drivers'],
  );
  /* a row a relation names still leads to it, and opens no list */
  await shows('the lists that are open after the list of a relation was closed', () => list.count(), 0);

  /* ---- the keys of the sheet (FR-026) ---- */

  /* Enter in a field goes back to its cell; from there the arrows move between the cells */
  await field(TECHNOLOGIES['smart-charging'], TECHNOLOGIES.name).focus();
  await press('Enter');
  await shows('where the keys are after Enter in a field that was not changed', at, [
    'cell',
    `r.${TECHNOLOGIES['smart-charging']}`,
    TECHNOLOGIES.name,
  ]);
  await press('ArrowRight');
  await shows('where the keys are after the arrow to the right', at, [
    'cell',
    `r.${TECHNOLOGIES['smart-charging']}`,
    TECHNOLOGIES.maturity,
  ]);
  await press('ArrowDown');
  await shows('where the keys are after the arrow down', at, [
    'cell',
    `r.${TECHNOLOGIES['dynamic-tariffs']}`,
    TECHNOLOGIES.maturity,
  ]);
  await press('ArrowLeft');
  await shows('where the keys are after the arrow to the left', at, [
    'cell',
    `r.${TECHNOLOGIES['dynamic-tariffs']}`,
    TECHNOLOGIES.name,
  ]);
  await press('ArrowUp');
  await shows('where the keys are after the arrow up', at, [
    'cell',
    `r.${TECHNOLOGIES['smart-charging']}`,
    TECHNOLOGIES.name,
  ]);
  await press('ArrowUp');
  await shows('where the keys are after the arrow up in the first row', at, [
    'cell',
    `r.${TECHNOLOGIES['smart-charging']}`,
    TECHNOLOGIES.name,
  ]);
  /* Tab goes to the next cell, and Shift+Tab to the one before */
  await press('Tab');
  await shows('where the keys are after Tab', at, [
    'cell',
    `r.${TECHNOLOGIES['smart-charging']}`,
    TECHNOLOGIES.maturity,
  ]);
  await press('Shift+Tab');
  await shows('where the keys are after Shift+Tab', at, [
    'cell',
    `r.${TECHNOLOGIES['smart-charging']}`,
    TECHNOLOGIES.name,
  ]);
  /* Enter starts an edit, with what the cell holds selected, and keeps it */
  await press('Enter');
  await shows('where the keys are after Enter on a cell', at, [
    'field',
    `r.${TECHNOLOGIES['smart-charging']}`,
    TECHNOLOGIES.name,
  ]);
  await shows(
    'what is selected of a text when its edit starts',
    () =>
      page.evaluate(() => [
        document.activeElement.selectionStart,
        document.activeElement.selectionEnd === document.activeElement.value.length,
      ]),
    [0, true],
  );
  await page.keyboard.type('Charging at night');
  await press('Enter');
  gestures++;
  await leaves('A text that is typed after Enter started its edit', table => [
    cell(table, TECHNOLOGIES['smart-charging'], TECHNOLOGIES.name),
    { text: 'Charging at night' },
  ]);
  await shows('where the keys are after Enter kept the edit', at, [
    'cell',
    `r.${TECHNOLOGIES['smart-charging']}`,
    TECHNOLOGIES.name,
  ]);
  /* Escape leaves the edit */
  await press('Enter');
  await page.keyboard.type('Something else');
  await press('Escape');
  await shows('where the keys are after Escape left the edit', at, [
    'cell',
    `r.${TECHNOLOGIES['smart-charging']}`,
    TECHNOLOGIES.name,
  ]);
  await shows(
    'the text after Escape left the edit',
    () => field(TECHNOLOGIES['smart-charging'], TECHNOLOGIES.name).inputValue(),
    'Charging at night',
  );
  /* Tab in a field keeps what was typed and goes to the next cell */
  await press('Enter');
  await page.keyboard.type('Smart charging');
  await press('Tab');
  gestures++;
  await leaves('A text that is typed and left with Tab', table => [
    cell(table, TECHNOLOGIES['smart-charging'], TECHNOLOGIES.name),
    { text: 'Smart charging' },
  ]);
  await shows('where the keys are after Tab in a field', at, [
    'cell',
    `r.${TECHNOLOGIES['smart-charging']}`,
    TECHNOLOGIES.maturity,
  ]);
  /* Enter on the cell of a selection opens its list, and Escape closes it */
  await press('Enter');
  await opened('the list of a selection, from the keys');
  await press('Escape');
  await closed();
  await shows('where the keys are after the list was closed', at, [
    'cell',
    `r.${TECHNOLOGIES['smart-charging']}`,
    TECHNOLOGIES.maturity,
  ]);
  /* Enter on the cell of a checkbox ticks it */
  for (const _ of [TECHNOLOGIES.tags, TECHNOLOGIES.since, TECHNOLOGIES.chosen]) {
    await press('ArrowRight');
  }
  await shows('where the keys are after three arrows', at, [
    'cell',
    `r.${TECHNOLOGIES['smart-charging']}`,
    TECHNOLOGIES.chosen,
  ]);
  await press('Enter');
  gestures++;
  await leaves('Enter on the cell of a box that is ticked', table => [
    cell(table, TECHNOLOGIES['smart-charging'], TECHNOLOGIES.chosen),
    null,
  ]);
  await shows(
    'the box after Enter on its cell',
    () => field(TECHNOLOGIES['smart-charging'], TECHNOLOGIES.chosen).isChecked(),
    false,
  );
  await press('Enter');
  gestures++;
  await leaves('Enter on the cell of a box that is not ticked', table => [
    cell(table, TECHNOLOGIES['smart-charging'], TECHNOLOGIES.chosen),
    { checked: true },
  ]);
  /* Enter on the cell of a relation to the items of the project opens the list of the items; one is chosen, and "Nothing" empties the cell */
  await press('ArrowRight');
  await press('ArrowRight');
  await shows('where the keys are after two arrows more', at, [
    'cell',
    `r.${TECHNOLOGIES['smart-charging']}`,
    TECHNOLOGIES.shown,
  ]);
  await press('Enter');
  await opened('the list of a relation to items');
  await page.keyboard.type('Rollout roadmap');
  await shows('the items that hold what is typed', offered, ['Rollout roadmap']);
  await press('Enter');
  await closed();
  gestures++;
  await shows(
    'the item a relation shows',
    () => field(TECHNOLOGIES['smart-charging'], TECHNOLOGIES.shown).locator('.kl').getAttribute('title'),
    'Open Rollout roadmap',
  );
  let linked = '';
  await leaves('An item that is chosen in the list of a relation to items', table => {
    linked = cell(table, TECHNOLOGIES['smart-charging'], TECHNOLOGIES.shown)?.rows?.[0]?.row ?? '';
    return [/^[0-9a-z]{25}$/.test(linked) && linked !== '4b45yc0pbvy1clhrchswqvaky', true];
  });
  await press('Enter');
  await opened('the list of a relation to items');
  await shows(
    'the lines of the list of a relation to items, of which the first empties it',
    async () => (await offered())[0],
    'Nothing',
  );
  await list.locator('[data-pick="none"]').click();
  await closed();
  gestures++;
  await leaves('"Nothing" of the list of a relation to items', table => [
    cell(table, TECHNOLOGIES['smart-charging'], TECHNOLOGIES.shown),
    null,
  ]);
  await undo();
  await leaves('One Undo after "Nothing"', table => [
    cell(table, TECHNOLOGIES['smart-charging'], TECHNOLOGIES.shown),
    { rows: [{ row: linked }] },
  ]);
  await shows(
    'the item a relation shows after one Undo',
    () => field(TECHNOLOGIES['smart-charging'], TECHNOLOGIES.shown).locator('.kl').getAttribute('title'),
    'Open Rollout roadmap',
  );
  /* Tab in the last cell of a row goes to the first of the next, and Shift+Tab back */
  await place(TECHNOLOGIES['smart-charging'], reviewed).focus();
  await press('Tab');
  await shows('where the keys are after Tab in the last cell of a row', at, [
    'cell',
    `r.${TECHNOLOGIES['dynamic-tariffs']}`,
    TECHNOLOGIES.name,
  ]);
  await press('Shift+Tab');
  await shows('where the keys are after Shift+Tab in the first cell of a row', at, [
    'cell',
    `r.${TECHNOLOGIES['smart-charging']}`,
    reviewed,
  ]);
  /* Shift+Enter adds a row under the row of the cell, and the keys are at its cell in the same column */
  await place(TECHNOLOGIES['dynamic-tariffs'], TECHNOLOGIES.since).focus();
  await press('Shift+Enter');
  gestures++;
  await shows('how many rows the table has after Shift+Enter', async () => (await rows()).length, IDS.length + 1);
  const underneath = (await rows())[2];
  await shows('the rows after Shift+Enter', rows, [...IDS.slice(0, 2), underneath, ...IDS.slice(2)]);
  await leaves('Shift+Enter on a cell', table => [
    [order(table), table.rows[2]],
    [[...IDS.slice(0, 2), underneath, ...IDS.slice(2)], { id: underneath }],
  ]);
  await shows('where the keys are after Shift+Enter', at, ['cell', `r.${underneath}`, TECHNOLOGIES.since]);
  await press('Enter');
  await page.keyboard.type('2030');
  await press('Enter');
  gestures++;
  await leaves('A number that is typed in the row that was added', table => [
    cell(table, underneath, TECHNOLOGIES.since),
    { number: 2030 },
  ]);

  /* ---- + New ends the table: a row after the last one ---- */
  await tool.locator('#km-row').click();
  gestures++;
  await shows('how many rows the table has after + New', async () => (await rows()).length, IDS.length + 2);
  const last = (await rows()).at(-1);
  await leaves('+ New under the rows', table => [table.rows.at(-1), { id: last }]);
  /* the name of the row that was added is what is typed next: its field has the focus, and takes what is typed */
  await shows('where the keys are after + New', at, ['field', `r.${last}`, TECHNOLOGIES.name]);
  await page.keyboard.type('Named at once');
  await press('Enter');
  gestures++;
  await leaves('A name that is typed right after + New', table => [
    table.rows.at(-1),
    { id: last, cells: [{ property: TECHNOLOGIES.name, text: 'Named at once' }] },
  ]);
  await undo();
  await leaves('Undo of the name of the row that was added', table => [table.rows.at(-1), { id: last }]);
  /* two relations that hold nothing are pressed for their lists */
  await field(last, TECHNOLOGIES.owner).click();
  await opened('the list of a relation that holds nothing');
  await press('Escape');
  await closed();
  await field(last, TECHNOLOGIES.shown).click();
  await opened('the list of a relation to items that holds nothing');
  await page.keyboard.type('Rollout dependencies');
  await press('Enter');
  await closed();
  gestures++;
  await leaves('An item that is chosen for a relation to items that held nothing', table => [
    /^[0-9a-z]{25}$/.test(cell(table, last, TECHNOLOGIES.shown)?.rows?.[0]?.row ?? ''),
    true,
  ]);

  /* ---- scenario 2: rows selected by their boxes; the bar says how many, sets a property, deletes and clears ---- */
  await shows('the bar of the selection while no row is selected', () => count('.km-selected'), 0);
  await line(TECHNOLOGIES.batteries).locator('.km-tick').check();
  await line(TECHNOLOGIES.forecasting).locator('.km-tick').check();
  await shows('what the bar says of two rows', selected, '2 rows selected');
  await tool.locator('#km-set').click();
  await shows('the properties the bar sets', menuLines, [
    'Maturity',
    'Tags',
    'Since',
    'In the strategy',
    ...(moments ? ['When', 'At'] : []),
    'Reviewed',
  ]);
  await choose('Maturity');
  await inner('Proven').click();
  gestures++;
  await leaves('An option that is set for the rows that are selected', table => [
    [
      cell(table, TECHNOLOGIES.batteries, TECHNOLOGIES.maturity),
      cell(table, TECHNOLOGIES.forecasting, TECHNOLOGIES.maturity),
    ],
    [{ option: TECHNOLOGIES.proven }, { option: TECHNOLOGIES.proven }],
  ]);
  /* it was one step: one Undo takes it back for both, and the rows are still selected */
  await undo();
  await leaves('One Undo after a property was set for two rows', table => [
    [
      cell(table, TECHNOLOGIES.batteries, TECHNOLOGIES.maturity),
      cell(table, TECHNOLOGIES.forecasting, TECHNOLOGIES.maturity),
    ],
    [{ option: made(table, TECHNOLOGIES.maturity, 'Retired') }, { option: TECHNOLOGIES.emerging }],
  ]);
  await shows(
    'the options the two rows show after one Undo',
    async () => [
      await field(TECHNOLOGIES.batteries, TECHNOLOGIES.maturity).evaluate(pick => pick.selectedOptions[0]?.textContent),
      await field(TECHNOLOGIES.forecasting, TECHNOLOGIES.maturity).evaluate(
        pick => pick.selectedOptions[0]?.textContent,
      ),
    ],
    ['Retired', 'Emerging'],
  );
  await shows('what the bar says after one Undo', selected, '2 rows selected');
  /* a number is asked, and set for both */
  await tool.locator('#km-set').click();
  await choose('Since');
  await asked.waitFor();
  await shows('what the dialog asks', async () => (await asked.locator('label').innerText()).trim(), 'Since of 2 rows');
  await asked.locator('#km-value').fill('2031');
  await asked.locator('.btn.pri').click();
  await asked.waitFor({ state: 'detached' });
  gestures++;
  await leaves('A number that is set for the rows that are selected', table => [
    [
      cell(table, TECHNOLOGIES.batteries, TECHNOLOGIES.since),
      cell(table, TECHNOLOGIES.forecasting, TECHNOLOGIES.since),
    ],
    [{ number: 2031 }, { number: 2031 }],
  ]);
  /* a box is ticked for both, and an item is added to what each holds */
  await tool.locator('#km-set').click();
  await choose('In the strategy');
  await inner('Checked').click();
  gestures++;
  await leaves('A box that is ticked for the rows that are selected', table => [
    [
      cell(table, TECHNOLOGIES.batteries, TECHNOLOGIES.chosen),
      cell(table, TECHNOLOGIES.forecasting, TECHNOLOGIES.chosen),
    ],
    [{ checked: true }, { checked: true }],
  ]);
  await tool.locator('#km-set').click();
  await choose('Tags');
  await inner('market').click();
  gestures++;
  await leaves('An item that is added for the rows that are selected', table => [
    [cell(table, TECHNOLOGIES.batteries, TECHNOLOGIES.tags), cell(table, TECHNOLOGIES.forecasting, TECHNOLOGIES.tags)],
    [
      {
        options: [
          { option: TECHNOLOGIES.grid },
          { option: made(table, TECHNOLOGIES.tags, 'storage') },
          { option: TECHNOLOGIES.market },
        ],
      },
      { options: [{ option: TECHNOLOGIES.data }, { option: TECHNOLOGIES.grid }, { option: TECHNOLOGIES.market }] },
    ],
  ]);
  /* Delete of the bar deletes both, in one step that one Undo takes back */
  const before = await rows();
  await tool.locator('#km-delete').click();
  gestures++;
  const without = before.filter(id => id !== TECHNOLOGIES.batteries && id !== TECHNOLOGIES.forecasting);
  await shows('the rows after the rows that were selected were deleted', rows, without);
  await leaves('"Delete" of the bar', table => [order(table), without]);
  await shows('the bar after its rows were deleted', () => count('.km-selected'), 0);
  await undo();
  await shows('the rows after one Undo', rows, before);
  await leaves('One Undo after two rows were deleted', table => [order(table), before]);
  /* the box of the header selects every row, and clears the selection */
  await tool.locator('#km-all').check();
  await shows('what the bar says of every row', selected, `${before.length} rows selected`);
  await tool.locator('#km-all').uncheck();
  await shows('the bar after the box of the header was unticked', () => count('.km-selected'), 0);
  /* the × of the bar clears the selection */
  await line(TECHNOLOGIES.hydrogen).locator('.km-tick').check();
  await shows('what the bar says of one row', selected, '1 row selected');
  await tool.locator('#km-clear').click();
  await shows('the bar after the selection was cleared', () => count('.km-selected'), 0);
  await shows(
    'the box of a row after the selection was cleared',
    () => line(TECHNOLOGIES.hydrogen).locator('.km-tick').isChecked(),
    false,
  );
  /* the Delete key deletes the rows that are selected, and nothing where none is */
  await place(TECHNOLOGIES.hydrogen, TECHNOLOGIES.since).focus();
  await press('Delete');
  await shows('the rows after Delete with no row selected', rows, before);
  await line(last).locator('.km-tick').check();
  await place(TECHNOLOGIES.hydrogen, TECHNOLOGIES.since).focus();
  await press('Delete');
  gestures++;
  await shows(
    'the rows after Delete with one row selected',
    rows,
    before.filter(id => id !== last),
  );
  await leaves('The Delete key', table => [order(table), before.filter(id => id !== last)]);

  /* ---- a row is moved: by the menu of its handle, and by dragging the handle ---- */
  let now = [...IDS.slice(0, 2), underneath, ...IDS.slice(2)];
  await shows('the rows before one is moved', rows, now);
  const handle = id => line(id).locator('.km-handle');
  await handle(TECHNOLOGIES['smart-meters']).click();
  /* Collaborate comes last where the page offers it */
  const rowLines = async () => (await menuLines()).filter(name => name !== 'Collaborate');
  /* each line that has keys shows them, as the Keymap says them */
  await shows('the menu of the handle of a row', rowLines, [
    'Move Up\nAlt+Shift+Up',
    'Move Down\nAlt+Shift+Down',
    'Link',
    'Delete\nDel',
  ]);
  const handleLines = await menuLines();
  await closeMenu();
  /* the context menu of a row is the menu of its handle */
  await line(TECHNOLOGIES['smart-meters']).locator('td').nth(1).click({ button: 'right' });
  await shows('the context menu of a row', menuLines, handleLines);
  await closeMenu();
  await handle(TECHNOLOGIES['smart-meters']).click();
  await choose('Move Up');
  gestures++;
  now = [...IDS.slice(0, 2), TECHNOLOGIES['smart-meters'], underneath, ...IDS.slice(3)];
  await shows('the rows after "Move Up"', rows, now);
  await leaves('"Move Up" of a row', table => [order(table), now]);
  await handle(TECHNOLOGIES['smart-meters']).click();
  await choose('Move Down');
  gestures++;
  now = [...IDS.slice(0, 2), underneath, ...IDS.slice(2)];
  await shows('the rows after "Move Down"', rows, now);
  await leaves('"Move Down" of a row', table => [order(table), now]);
  /* the first row is not moved up, and the last not down */
  await handle(TECHNOLOGIES['smart-charging']).click();
  await shows(
    'the lines that are not offered for the first row',
    async () =>
      (await page.locator('body > .menu > .mi.dis').allInnerTexts()).map(words => words.replace(/\s+/g, ' ').trim()),
    ['Move Up Alt+Shift+Up'],
  );
  await closeMenu();
  /* the handle is dragged to after another row, and to before the first */
  const first = await line(TECHNOLOGIES['smart-charging']).boundingBox();
  await drag(handle(TECHNOLOGIES.hydrogen), first.x + 20, first.y + first.height + 3);
  gestures++;
  now = [TECHNOLOGIES['smart-charging'], TECHNOLOGIES.hydrogen, ...now.slice(1, -1)];
  await shows('the rows after a handle was dragged', rows, now);
  await leaves('The handle of a row that is dragged', table => [order(table), now]);
  if (await page.locator('body > .menu').count()) {
    fail('A handle that was dragged opened its menu.');
  }
  const top = await line(TECHNOLOGIES['smart-charging']).boundingBox();
  await drag(handle(underneath), top.x + 20, top.y + 2);
  gestures++;
  now = [underneath, ...now.filter(id => id !== underneath)];
  await shows('the rows after a handle was dragged to before the first row', rows, now);
  await leaves('The handle of a row that is dragged to before the first row', table => [order(table), now]);
  /* Delete of the menu deletes the row */
  await handle(underneath).click();
  await choose('Delete');
  gestures++;
  now = now.filter(id => id !== underneath);
  await shows('the rows after "Delete" of the menu of a handle', rows, now);
  await leaves('"Delete" of the menu of a handle', table => [order(table), now]);

  /* ---- scenario 3: in a view with a sort a dragged row does not move, and the menu says why ---- */
  await tool.locator('.km-view[data-el="v.2"]').click();
  await tool.locator('.km-view.on[data-el="v.2"]').waitFor();
  gestures++;
  const sorted = await rows();
  const some = await line(sorted[0]).boundingBox();
  await drag(handle(sorted.at(-1)), some.x + 20, some.y + 2);
  await shows('the rows of a view with a sort after a handle was dragged', rows, sorted);
  await leaves('The handle of a row that is dragged in a view with a sort', table => [order(table), now]);
  if (await page.locator('body > .menu').count()) {
    fail('A handle that was dragged in a view with a sort opened its menu.');
  }
  await handle(sorted[1]).click();
  await shows(
    'the lines that are not offered in a view with a sort',
    async () =>
      (await page.locator('body > .menu > .mi.dis > span:not(.lead):not(.why)').allInnerTexts()).map(words =>
        words.trim(),
      ),
    ['Move Up', 'Move Down'],
  );
  await closeMenu();
  await shows(
    'what the handle of a row says in a view with a sort',
    () => handle(sorted[1]).getAttribute('title'),
    'The sort of the view gives the order of its rows.',
  );
  await tool.locator('.km-view[data-el="v.0"]').click();
  await tool.locator('.km-view.on[data-el="v.0"]').waitFor();
  gestures++;
  await shows('the rows of the view without a sort', rows, now);

  /* ---- scenario 4: a calculation chosen under a column shows its value for the rows in sight ---- */
  const numbers = () =>
    tool.locator(`tbody tr[data-el] [data-c="${TECHNOLOGIES.since}"]`).evaluateAll(fields =>
      fields
        .map(one => one.value)
        .filter(Boolean)
        .map(Number),
    );
  const said = (label, value) => `${label} ${value}`.toUpperCase();
  await shows(
    'what the columns come to at first',
    async () => [(await under(TECHNOLOGIES.name)).toUpperCase(), (await under(TECHNOLOGIES.since)).toUpperCase()],
    [said('Count', now.length), said('Range', Math.max(...(await numbers())) - Math.min(...(await numbers())))],
  );
  await tool.locator(`tfoot td[data-sum="${TECHNOLOGIES.since}"]`).click();
  await shows('the calculations of a number', menuLines, ['None', ...COUNTS, ...NUMBERS]);
  await shows(
    'the calculation that is ticked',
    async () =>
      (await page.locator('body > .menu > .mi', { has: page.locator('.lead svg') }).allInnerTexts()).map(words =>
        words.trim(),
      ),
    ['Range'],
  );
  await choose('Max');
  gestures++;
  await leaves('A calculation that is chosen under a column', table => [calculates(table, TECHNOLOGIES.since), 'max']);
  await shows(
    'what the column comes to after "Max"',
    async () => (await under(TECHNOLOGIES.since)).toUpperCase(),
    said('Max', Math.max(...(await numbers()))),
  );
  /* the calculations are those of the type of the column, and a box is called what it is */
  await tool.locator(`tfoot td[data-sum="${TECHNOLOGIES.maturity}"]`).click();
  await shows('the calculations of a selection', menuLines, ['None', ...COUNTS]);
  await closeMenu();
  await tool.locator(`tfoot td[data-sum="${reviewed}"]`).click();
  await shows('the calculations of a date', menuLines, [
    'None',
    ...COUNTS,
    'Earliest date',
    'Latest date',
    'Date range',
  ]);
  await choose('Earliest date');
  gestures++;
  await leaves('A calculation that is chosen under a column of dates', table => [
    calculates(table, reviewed),
    'earliest',
  ]);
  await shows(
    'what a column of dates comes to',
    async () => (await under(reviewed)).toUpperCase(),
    said('Earliest', '2026-12-24'),
  );
  /* the line is reached and pressed with the keys too */
  await tool.locator(`tfoot td[data-sum="${TECHNOLOGIES.chosen}"]`).focus();
  await press('Enter');
  await shows('the calculations of a checkbox', menuLines, [
    'None',
    'Count all',
    'Count values',
    'Count unique values',
    'Count unchecked',
    'Count checked',
    'Percent unchecked',
    'Percent checked',
  ]);
  await choose('Percent checked');
  gestures++;
  await leaves('A calculation that is chosen with the keys', table => [
    calculates(table, TECHNOLOGIES.chosen),
    'percent-not-empty',
  ]);
  const checked = await tool.locator(`tbody tr[data-el] [data-c="${TECHNOLOGIES.chosen}"]:checked`).count();
  await shows(
    'what a column of boxes comes to',
    async () => (await under(TECHNOLOGIES.chosen)).toUpperCase(),
    said('Checked', `${Math.round((100 * checked) / now.length)}%`),
  );
  /* None takes the calculation away, and the line offers to choose one */
  await tool.locator(`tfoot td[data-sum="${TECHNOLOGIES.tags}"]`).click();
  await choose('None');
  gestures++;
  await leaves('"None" under a column', table => [calculates(table, TECHNOLOGIES.tags), null]);
  await shows(
    'what the line offers under a column without a calculation',
    () => tool.locator(`tfoot td[data-sum="${TECHNOLOGIES.tags}"] .km-ask`).innerText(),
    'CALCULATE',
  );

  /* ---- a view with groups: every group ends with a line for a new row and has its own calculations ---- */
  await tool.locator(`thead th[data-el="p.${TECHNOLOGIES.maturity}"]`).click();
  await page.locator('body > .menu').waitFor();
  await choose('Group');
  gestures++;
  await tool.locator('tr.km-group').first().waitFor();
  const groups = (await headings()).length;
  await shows(
    'the lines for a new row and the lines of calculations of the groups',
    async () => [
      await count('tbody tr.km-new'),
      await count('tbody tr.km-sums'),
      await count('tfoot tr.km-new'),
      await count('tfoot tr.km-sums'),
    ],
    [groups, groups, 1, 1],
  );
  /* what each group comes to: as many rows as it has, and the largest of its numbers */
  const perGroup = () =>
    tool.locator('tbody tr.km-sums').evaluateAll(
      (lines, { name, since }) =>
        lines.map(sums => {
          const values = [];
          let rows = 0;
          for (
            let one = sums.previousElementSibling;
            one && !one.classList.contains('km-group');
            one = one.previousElementSibling
          ) {
            if (!one.dataset.el) {
              continue;
            }
            rows++;
            const value = one.querySelector(`[data-c="${since}"]`).value;
            if (value) {
              values.push(Number(value));
            }
          }
          const text = id => sums.querySelector(`[data-sum="${id}"]`).textContent.trim();
          return [
            text(name) === `Count ${rows}`,
            text(since) === (values.length ? `Max ${Math.max(...values)}` : 'Calculate'),
            rows,
          ];
        }),
      { name: TECHNOLOGIES.name, since: TECHNOLOGIES.since },
    );
  await shows(
    'whether each group says how many rows it has and the largest of its numbers',
    async () => (await perGroup()).map(([counted, largest]) => [counted, largest]),
    Array.from({ length: groups }, () => [true, true]),
  );
  await shows(
    'how many rows the groups have together',
    async () => (await perGroup()).reduce((sum, [, , has]) => sum + has, 0),
    now.length,
  );
  /* + New of a group adds a row with the value that puts it in that group, in one step */
  const proven = async () => (await headings()).find(heading => heading.startsWith('Proven '));
  const had = Number((await proven()).split(' ').at(-1));
  await tool.locator(`tbody tr.km-new[data-new="${TECHNOLOGIES.proven}"] .km-row-in`).click();
  gestures++;
  await shows('the heading of a group after a row was added in it', proven, `Proven ${had + 1}`);
  const grouped = (await rows()).find(id => !now.includes(id));
  await leaves('+ New of a group', table => [
    table.rows.at(-1),
    { id: grouped, cells: [{ property: TECHNOLOGIES.maturity, option: TECHNOLOGIES.proven }] },
  ]);
  await shows('where the keys are after + New of a group', at, ['field', `r.${grouped}`, TECHNOLOGIES.name]);
  await shows(
    'the option the row that was added in a group shows',
    () => field(grouped, TECHNOLOGIES.maturity).evaluate(pick => pick.selectedOptions[0]?.textContent),
    'Proven',
  );
  /* Shift+Enter on a cell of a row of a group adds a row to that group too */
  await place(grouped, TECHNOLOGIES.since).focus();
  await press('Shift+Enter');
  gestures++;
  await shows('the heading of a group after Shift+Enter in it', proven, `Proven ${had + 2}`);
  await leaves('Shift+Enter on a cell of a row of a group', table => [
    table.rows.at(-1).cells,
    [{ property: TECHNOLOGIES.maturity, option: TECHNOLOGIES.proven }],
  ]);
  return { gestures };
}
