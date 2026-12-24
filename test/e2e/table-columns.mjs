/* The columns and properties of a knowledge table as a person works with them on the table itself (spec 098, user
   story 3), made on the table "Risks" of the Smart Charging Strategy example, which is open in the page in its view
   "All risks": the menu of a column, a column dragged and made narrower, a new property, a change of type, and the
   panel of the options. The online version and a clone make the same gestures, so they are written once. Where the table
   is a file, read gives what the file holds, and each gesture is compared with what the definition of the designer
   says it leaves (definitions/designers/knowledge.md, "Changing a property's type" and "Gestures and operations"). */
import { RISKS } from './example-ids.mjs';
import { walker } from './table-walk.mjs';

/* the rows of the example, by what they are of: how severe, the chance in 5, and whether they are handled; the view
   shows them by their chance, the highest first
     hype       Low     4  handled
     rebound    High    3  handled
     too-few    Medium  3  open
     no-tariff  High    2  open */
const NAMES = ['Name', 'Severity', 'Chance in 5', 'Threatens', 'About', 'Handled', 'Seen in'];
const IDS = [RISKS.name, RISKS.severity, RISKS.chance, RISKS.threatens, RISKS.about, RISKS.handled, RISKS.seen];
/* What the view of the example calculates under its columns, which it lists them for up to Handled; and a column as
   the view lists it, with what is said of it beside that, in the order the file has them. */
const CALCULATED = {
  [RISKS.name]: 'count-all',
  [RISKS.severity]: 'count-unique',
  [RISKS.chance]: 'range',
  [RISKS.handled]: 'count-not-empty',
};
const column = (property, said = {}) => ({
  property,
  ...said,
  ...(CALCULATED[property] ? { calculate: CALCULATED[property] } : {}),
});
/* the least a column is wide, in pixels: "at least 32" */
const NARROWEST = 32;

/* Walks the columns of the Risks table: their width, order, freezing and hiding, with Undo after each. */
export async function columnsOfRisks(page, { read }) {
  /* how many steps of Undo the gestures made so far are */
  let gestures = 0;
  const {
    tool,
    fail,
    shows,
    leaves,
    rows,
    chips,
    headings,
    columns,
    columnOf,
    optionOf,
    menuLines,
    choose,
    drag,
    undo,
  } = walker(page, {
    read,
    undone: () => gestures--,
  });
  const head = id => tool.locator(`thead th[data-el="p.${id}"]`);
  /* the menu of a column, by a press on its header */
  const menuOf = async id => {
    await head(id).click();
    await page.locator('body > .menu').waitFor();
  };
  const closeMenu = async () => {
    await page.keyboard.press('Escape');
    await page.locator('body > .menu').waitFor({ state: 'detached' });
  };
  const pick = async (id, line) => {
    await menuOf(id);
    await choose(line);
  };
  /* a line of the menu that a line of the menu opens */
  const inner = name =>
    page.locator('body > .menu > .mi > .menu > .mi', { has: page.locator(`:scope > span:text-is("${name}")`) }).first();
  /* what a dialog asks, and its confirmation */
  const confirm = async says => {
    const dialog = page.locator('.veil .dlg');
    await dialog.waitFor();
    if (says !== undefined) {
      const asked = (await dialog.locator('p').innerText()).trim();
      if (asked !== says) {
        fail(`The dialog asks ${JSON.stringify(asked)} where ${JSON.stringify(says)} was expected.`);
      }
    }
    await dialog.locator('.btn.pri').click();
    await dialog.waitFor({ state: 'detached' });
  };
  const refused = why =>
    page
      .locator('.toast, [data-panel="problems"] .prb > button', { hasText: why })
      .waitFor({ state: 'attached', timeout: 3000 });
  /* a new property, by the dialog that asks its name and then its type */
  const add = async (name, type) => {
    const dialog = page.locator('.veil .dlg');
    await dialog.waitFor();
    if (!(await dialog.locator('#kp-name').evaluate(field => field === document.activeElement))) {
      fail('The name of a new property does not have the focus.');
    }
    await dialog.locator('#kp-name').fill(name);
    await dialog.locator('#kp-type').selectOption({ label: type });
    await dialog.locator('.btn.pri').click();
    await dialog.waitFor({ state: 'detached' });
  };
  const property = (table, id) => table.properties.find(one => one.id === id);
  const named = (table, name) => table.properties.find(one => one.name === name);
  const view = table => table.views.find(one => one.id === RISKS['all-risks']);
  /* what each row has for a property: its cell without the property, or nothing */
  const cells = (table, id) =>
    Object.fromEntries(
      table.rows.map(row => {
        const cell = row.cells?.find(one => one.property === id);
        if (!cell) {
          return [row.id, null];
        }
        const { property: _, ...value } = cell;
        return [row.id, value];
      }),
    );
  const widthOf = async id => Math.round((await head(id).boundingBox()).width);
  /* a cell of a row, by the property it is of */
  const cell = (row, id) => tool.locator(`tbody tr[data-el="r.${row}"] [data-c="${id}"]`);

  const was = read ? await read() : undefined;
  await shows('the columns of the table at first', columns, NAMES);
  await shows('the rows of the table at first', rows, [
    RISKS.hype,
    RISKS.rebound,
    RISKS['too-few'],
    RISKS['no-tariff'],
  ]);

  /* ---- scenarios 1 and 3: a press on a header opens the menu of its column, with the entries that apply to it ---- */
  const EVERY = [
    'Rename',
    'Change type',
    'Edit options',
    'Filter',
    'Sort ascending',
    'Sort descending',
    'Group',
    'Hide in view',
    'Wrap text',
    'Freeze up to column',
    'Move left',
    'Move right',
    'Insert left',
    'Insert right',
    'Duplicate',
    'Delete',
  ];
  const without = (...lines) => EVERY.filter(line => !lines.includes(line));
  await menuOf(RISKS.severity);
  await shows('the menu of the column of a selection', menuLines, EVERY);
  await closeMenu();
  await menuOf(RISKS.chance);
  await shows('the menu of the column of a number', menuLines, without('Edit options', 'Group'));
  await closeMenu();
  await menuOf(RISKS.handled);
  await shows('the menu of the column of a checkbox', menuLines, without('Edit options'));
  await closeMenu();
  /* the property that names a row is not deleted, hidden or given another type */
  await menuOf(RISKS.name);
  await shows(
    'the menu of the column that names a row',
    menuLines,
    without('Change type', 'Edit options', 'Group', 'Hide in view', 'Delete'),
  );
  await closeMenu();

  /* ---- Rename: the property is named in its header; a name another property has is refused, ignoring case ---- */
  await pick(RISKS.chance, 'Rename');
  await head(RISKS.chance).locator('.km-name').fill('Chance');
  await head(RISKS.chance).locator('.km-name').press('Enter');
  gestures++;
  await shows('the columns after one was renamed', columns, NAMES.with(2, 'Chance'));
  await leaves('Rename of a column', table => [property(table, RISKS.chance).name, 'Chance']);
  await pick(RISKS.chance, 'Rename');
  await head(RISKS.chance).locator('.km-name').fill('severity');
  await head(RISKS.chance).locator('.km-name').press('Enter');
  await refused('Another property is called Severity.');
  await shows('the columns after a name another property has was refused', columns, NAMES.with(2, 'Chance'));
  await pick(RISKS.chance, 'Rename');
  await head(RISKS.chance).locator('.km-name').fill('Left with Escape');
  await head(RISKS.chance).locator('.km-name').press('Escape');
  await shows('the columns after a name was left with Escape', columns, NAMES.with(2, 'Chance'));
  await leaves('A name that is refused and one that is left', table => [property(table, RISKS.chance).name, 'Chance']);

  /* ---- Sort ascending, Sort descending: the sort by the column, or one more sort ---- */
  await pick(RISKS.chance, 'Sort ascending');
  gestures++;
  await shows('the rows after "Sort ascending"', rows, [
    RISKS['no-tariff'],
    RISKS.rebound,
    RISKS['too-few'],
    RISKS.hype,
  ]);
  await leaves('"Sort ascending" of a column the view sorts by', table => [
    view(table).sorts,
    [{ property: RISKS.chance }],
  ]);
  await pick(RISKS.severity, 'Sort descending');
  gestures++;
  await shows('the rows after "Sort descending" of a second column', rows, [
    RISKS['no-tariff'],
    RISKS['too-few'],
    RISKS.rebound,
    RISKS.hype,
  ]);
  await leaves('"Sort descending" of another column', table => [
    view(table).sorts,
    [{ property: RISKS.chance }, { property: RISKS.severity, direction: 'descending' }],
  ]);
  await shows('what the bar says of the sorts', () => chips('sort'), ['Chance', 'Severity']);

  /* ---- Filter: a condition by the column, and the editor of the filter opens ---- */
  await pick(RISKS.handled, 'Filter');
  gestures++;
  await shows(
    'the editors that are open after "Filter"',
    () => tool.locator('.km-editor').evaluateAll(list => list.map(one => one.dataset.editor)),
    ['filter'],
  );
  await shows('the rows after "Filter" of a checkbox', rows, [RISKS.rebound, RISKS.hype]);
  await leaves('"Filter" of a column', table => [
    view(table).filter,
    [{ property: RISKS.handled, operator: 'is-checked' }],
  ]);
  await tool.locator('.km-views .chip[data-says="filter"] .fb-x').click();
  gestures++;
  await shows('the rows after the condition was removed', rows, [
    RISKS['no-tariff'],
    RISKS['too-few'],
    RISKS.rebound,
    RISKS.hype,
  ]);
  /* a press outside the popup of the editor closes it */
  await shows('the editors that are open after a press outside the popup', () => tool.locator('.km-editor').count(), 0);

  /* ---- Group: the view is grouped by the column, and not grouped when it is chosen again ---- */
  await pick(RISKS.severity, 'Group');
  gestures++;
  await shows('the groups after "Group"', async () => (await headings()).slice(0, 3), ['High 2', 'Medium 1', 'Low 1']);
  await leaves('"Group" of a column', table => [view(table).groupBy, RISKS.severity]);
  await pick(RISKS.severity, 'Group');
  gestures++;
  await shows('the groups after "Group" was chosen again', headings, []);
  await leaves('"Group" of the column a view is grouped by', table => ['groupBy' in view(table), false]);

  /* ---- Hide in view: the column is listed where it shows, so that it shows there again ---- */
  await pick(RISKS.about, 'Hide in view');
  gestures++;
  await shows(
    'the columns after "Hide in view"',
    columns,
    NAMES.with(2, 'Chance').filter(name => name !== 'About'),
  );
  await leaves('"Hide in view"', table => [
    view(table).columns,
    [
      ...[RISKS.name, RISKS.severity, RISKS.chance, RISKS.threatens].map(id => column(id)),
      column(RISKS.about, { visible: false }),
      column(RISKS.handled),
    ],
  ]);
  await tool.locator('#km-settings').click();
  await choose('Property visibility');
  await tool.locator(`[data-shows="${RISKS.about}"]`).click();
  gestures++;
  await shows('the columns after the hidden one shows again, where it was', columns, NAMES.with(2, 'Chance'));
  await tool.locator('#km-editor-x').click();

  /* ---- Wrap text ---- */
  await pick(RISKS.name, 'Wrap text');
  gestures++;
  await leaves('"Wrap text"', table => [view(table).columns[0], column(RISKS.name, { wrap: true })]);
  await shows(
    'the cells of a column that wraps',
    () => tool.locator(`tbody td.wraps[data-col="${RISKS.name}"]`).count(),
    4,
  );
  await pick(RISKS.name, 'Wrap text');
  gestures++;
  await leaves('"Wrap text" of a column that wraps', table => [view(table).columns[0], column(RISKS.name)]);

  /* ---- Freeze up to column: the columns up to it stay in sight when the table is scrolled sideways ---- */
  await pick(RISKS.severity, 'Freeze up to column');
  gestures++;
  await leaves('"Freeze up to column"', table => [view(table).freeze, RISKS.severity]);
  await shows(
    'the headers that are frozen',
    () => tool.locator('thead th.km-frozen').evaluateAll(list => list.map(one => one.dataset.col)),
    [RISKS.name, RISKS.severity],
  );
  /* the sheet is made narrower than its columns, so that it scrolls; the frozen ones stay where they are */
  const scroll = tool.locator('.scroll');
  const before = [
    await head(RISKS.name).boundingBox(),
    await head(RISKS.severity).boundingBox(),
    await head(RISKS.handled).boundingBox(),
  ];
  const scrolled = await scroll.evaluate(sheet => {
    sheet.style.maxWidth = '420px';
    sheet.scrollLeft = 150;
    return sheet.scrollLeft;
  });
  if (scrolled < 100) {
    fail(`The sheet does not scroll sideways: it is at ${scrolled}.`);
  }
  const after = [
    await head(RISKS.name).boundingBox(),
    await head(RISKS.severity).boundingBox(),
    await head(RISKS.handled).boundingBox(),
  ];
  if (Math.abs(after[0].x - before[0].x) > 1 || Math.abs(after[1].x - before[1].x) > 1) {
    fail(`A frozen column moved when the table was scrolled sideways: ${before[1].x} to ${after[1].x}.`);
  }
  if (Math.abs(before[2].x - after[2].x - scrolled) > 1) {
    fail(`A column that is not frozen stayed when the table was scrolled sideways: ${before[2].x} to ${after[2].x}.`);
  }
  await scroll.evaluate(sheet => {
    sheet.scrollLeft = 0;
    sheet.style.maxWidth = '';
  });
  await menuOf(RISKS.severity);
  await shows(
    'the menu of the column a view freezes up to',
    async () =>
      (await menuLines()).includes('Unfreeze columns') && !(await menuLines()).includes('Freeze up to column'),
    true,
  );
  await choose('Unfreeze columns');
  gestures++;
  await leaves('"Unfreeze columns"', table => ['freeze' in view(table), false]);
  await shows(
    'the headers that are frozen after "Unfreeze columns"',
    () => tool.locator('thead th.km-frozen').count(),
    0,
  );

  /* ---- a column is moved by its menu and by dragging its header: in this view, and not among the properties ---- */
  await pick(RISKS.severity, 'Move right');
  gestures++;
  await shows('the columns after "Move right"', columns, [
    'Name',
    'Chance',
    'Severity',
    'Threatens',
    'About',
    'Handled',
    'Seen in',
  ]);
  await pick(RISKS.severity, 'Move left');
  gestures++;
  await shows('the columns after "Move left"', columns, NAMES.with(2, 'Chance'));
  await menuOf(RISKS.name);
  if (!(await page.locator('body > .menu > .mi.dis', { hasText: 'Move left' }).count())) {
    fail('"Move left" is offered for the first column.');
  }
  await closeMenu();
  /* The table is wider than the document area, and a sheet scrolls by itself under a header that is held at its
     side. The header that is dragged here and the place it is dragged to are in sight together, in a window as wide
     as the one of a clone too, so that where it lands is where the pointer was. */
  const to = await head(RISKS.severity).boundingBox();
  await drag(head(RISKS.threatens), to.x + 4, to.y + to.height / 2);
  gestures++;
  await shows('the columns after a header was dragged', columns, [
    'Name',
    'Threatens',
    'Severity',
    'Chance',
    'About',
    'Handled',
    'Seen in',
  ]);
  await leaves('A header that is dragged', table => [
    [view(table).columns.map(one => one.property), table.properties.map(one => one.id)],
    /* the columns the view lists are those up to Handled, the last it calculates something under */
    [[RISKS.name, RISKS.threatens, RISKS.severity, RISKS.chance, RISKS.about, RISKS.handled], IDS],
  ]);
  if (await page.locator('body > .menu').count()) {
    fail('A header that was dragged opened its menu.');
  }

  /* ---- scenario 4: the right border of a header is dragged; the column follows, and one width is written ---- */
  const wide = await widthOf(RISKS.name);
  const border = head(RISKS.name).locator('.km-size');
  const grip = await border.boundingBox();
  const [gripX, gripY] = [grip.x + grip.width / 2, grip.y + grip.height / 2];
  await page.mouse.move(gripX, gripY);
  await page.mouse.down();
  await page.mouse.move(gripX - 40, gripY, { steps: 4 });
  await shows('the width of a column while its border is dragged', () => widthOf(RISKS.name), wide - 40);
  if (read) {
    const meanwhile = view(await read()).columns.find(one => one.property === RISKS.name);
    if (meanwhile.width !== undefined) {
      fail('A width was written while the border was still being dragged.');
    }
  }
  await page.mouse.move(gripX - 100, gripY, { steps: 4 });
  await page.mouse.up();
  gestures++;
  await shows('the width of a column after its border was let go', () => widthOf(RISKS.name), wide - 100);
  await leaves('The right border of a header that is dragged', table => [
    view(table).columns.find(one => one.property === RISKS.name),
    column(RISKS.name, { width: wide - 100 }),
  ]);
  /* never narrower than the smallest width */
  const narrow = await head(RISKS.threatens).locator('.km-size').boundingBox();
  await page.mouse.move(narrow.x + narrow.width / 2, narrow.y + narrow.height / 2);
  await page.mouse.down();
  await page.mouse.move(narrow.x - 600, narrow.y + narrow.height / 2, { steps: 6 });
  await shows(
    'the width of a column while it is dragged past the smallest width',
    () => widthOf(RISKS.threatens),
    NARROWEST,
  );
  await page.mouse.up();
  gestures++;
  await shows('the width of a column that was dragged as narrow as it goes', () => widthOf(RISKS.threatens), NARROWEST);
  await leaves('A border that is dragged past the smallest width', table => [
    view(table).columns.find(one => one.property === RISKS.threatens),
    column(RISKS.threatens, { width: NARROWEST }),
  ]);
  if (await page.locator('body > .menu').count()) {
    fail('A border that was dragged opened the menu of its column.');
  }
  /* a width has a way without the pointer too (FR-026): the Properties of the property that a press on its header
     picks have it as a field */
  await menuOf(RISKS.severity);
  await closeMenu();
  if (await page.locator('[data-panel="properties"]').isHidden()) {
    await page.locator('[data-tw="properties"]').click();
  }
  const typed = page.locator('[data-panel="properties"] [data-f="Width"]').first();
  await typed.fill('120');
  await typed.press('Enter');
  gestures++;
  await shows('the width of a column that was typed in the Properties', () => widthOf(RISKS.severity), 120);
  await leaves('A width that is typed in the Properties', table => [
    view(table).columns.find(one => one.property === RISKS.severity),
    column(RISKS.severity, { width: 120 }),
  ]);

  /* ---- the + after the last header, Insert left and Insert right ask a name and then a type, and add it there ---- */
  await tool.locator('#km-property').click();
  await add('Owner', 'Text');
  gestures++;
  await shows('the columns after the + after the last header', async () => (await columns()).at(-1), 'Owner');
  const owner = await columnOf('Owner');
  await leaves('The + after the last header', table => [
    table.properties.at(-1),
    { id: owner, name: 'Owner', type: 'text' },
  ]);
  await pick(RISKS.severity, 'Insert left');
  await add('Since', 'Date');
  gestures++;
  await shows('the columns after "Insert left"', columns, [
    'Name',
    'Threatens',
    'Since',
    'Severity',
    'Chance',
    'About',
    'Handled',
    'Seen in',
    'Owner',
  ]);
  const since = await columnOf('Since');
  await leaves('"Insert left"', table => [
    [named(table, 'Since'), table.properties.map(one => one.id)],
    /* "after the column to the left" among the properties too, which is Threatens here */
    [
      { id: since, name: 'Since', type: 'date' },
      [RISKS.name, RISKS.severity, RISKS.chance, RISKS.threatens, since, RISKS.about, RISKS.handled, RISKS.seen, owner],
    ],
  ]);
  await pick(RISKS.name, 'Insert left');
  await add('owner', 'Number');
  gestures++;
  await shows('the columns after "Insert left" of the first column', async () => (await columns()).slice(0, 2), [
    'owner 2',
    'Name',
  ]);
  const owner2 = await columnOf('owner 2');
  await leaves('"Insert left" of the first column', table => [
    table.properties[0],
    /* a name another property has, ignoring case, gets a number */
    { id: owner2, name: 'owner 2', type: 'number' },
  ]);
  /* a property no row has a value for is deleted without a question */
  await pick(owner2, 'Delete');
  gestures++;
  await shows('the columns after a property without values was deleted', async () => (await columns())[0], 'Name');
  await pick(since, 'Insert right');
  await page.locator('.veil .dlg [data-x]').click();
  await page.locator('.veil .dlg').waitFor({ state: 'detached' });
  await shows('the columns after a new property was not added after all', async () => (await columns()).length, 9);

  /* ---- scenario 2: a change of type converts every value that has a meaning in the new type, in the same step ---- */
  /* the rows are converted in the order the file has them, in which "rebound" comes before "hype": the option is
     named as the first of them wrote it */
  for (const [row, text] of [
    [RISKS.hype, 'grid team'],
    [RISKS.rebound, 'Grid team'],
    [RISKS['too-few'], 'Market desk'],
  ]) {
    await cell(row, owner).fill(text);
    await cell(row, owner).press('Enter');
    await cell(row, owner).blur();
    gestures++;
    await leaves('A text that is typed in a cell', table => [cells(table, owner)[row], { text }]);
  }
  await menuOf(owner);
  await choose('Change type');
  await inner('Selection').click();
  gestures++;
  await leaves('A text property that becomes a selection', table => [
    [property(table, owner), cells(table, owner)],
    [
      {
        id: owner,
        name: 'Owner',
        type: 'selection',
        /* "the option of that name, ignoring case, created when there is none" */
        options: [
          { id: optionOf(table, owner, 'Grid team'), name: 'Grid team' },
          { id: optionOf(table, owner, 'Market desk'), name: 'Market desk' },
        ],
      },
      {
        [RISKS['no-tariff']]: null,
        [RISKS.rebound]: { option: optionOf(table, owner, 'Grid team') },
        [RISKS['too-few']]: { option: optionOf(table, owner, 'Market desk') },
        [RISKS.hype]: { option: optionOf(table, owner, 'Grid team') },
      },
    ],
  ]);
  await shows(
    'what the cells of a text property that became a selection show',
    () =>
      tool
        .locator(`tbody select[data-c="${owner}"]`)
        .evaluateAll(list => list.map(one => one.selectedOptions[0].textContent)),
    ['', 'Market desk', 'Grid team', 'Grid team'],
  );
  await menuOf(owner);
  await choose('Change type');
  await inner('Text').click();
  gestures++;
  await leaves('A selection that becomes a text', table => [
    cells(table, owner),
    /* "the option's name": the row that was typed in small letters has the name of the option it became */
    {
      [RISKS['no-tariff']]: null,
      [RISKS.rebound]: { text: 'Grid team' },
      [RISKS['too-few']]: { text: 'Market desk' },
      [RISKS.hype]: { text: 'Grid team' },
    },
  ]);
  /* a number becomes its written form, and a text that is a number is parsed; no value is thrown away */
  await menuOf(RISKS.chance);
  await choose('Change type');
  await inner('Text').click();
  gestures++;
  await leaves('A number that becomes a text', table => [
    cells(table, RISKS.chance),
    {
      [RISKS['no-tariff']]: { text: '2' },
      [RISKS.rebound]: { text: '3' },
      [RISKS['too-few']]: { text: '3' },
      [RISKS.hype]: { text: '4' },
    },
  ]);
  /* The file has the texts a moment before the page has drawn them, and a cell that is drawn again shows what the
     table holds: what is typed into the number cell in that moment is gone with it, and the table keeps "4". A
     person types once the column shows as text, and so does the walk. */
  await tool.locator(`tbody tr[data-el="r.${RISKS.hype}"] [data-c="${RISKS.chance}"]:not(.num)`).waitFor();
  await cell(RISKS.hype, RISKS.chance).fill('often');
  await cell(RISKS.hype, RISKS.chance).press('Enter');
  await cell(RISKS.hype, RISKS.chance).blur();
  gestures++;
  await menuOf(RISKS.chance);
  await choose('Change type');
  await inner('Number').click();
  gestures++;
  await leaves('A text that becomes a number', table => [
    cells(table, RISKS.chance),
    /* "a value that has none keeps its old key" */
    {
      [RISKS['no-tariff']]: { number: 2 },
      [RISKS.rebound]: { number: 3 },
      [RISKS['too-few']]: { number: 3 },
      [RISKS.hype]: { text: 'often' },
    },
  ]);

  /* ---- Duplicate: the property and its options right after it; the values are not copied ---- */
  await pick(RISKS.severity, 'Duplicate');
  gestures++;
  await shows('the columns after "Duplicate"', async () => (await columns()).slice(3, 5), ['Severity', 'Severity 2']);
  const severity2 = await columnOf('Severity 2');
  await leaves('"Duplicate"', table => [
    [named(table, 'Severity 2'), cells(table, severity2)],
    [
      {
        id: severity2,
        name: 'Severity 2',
        type: 'selection',
        options: [
          { id: RISKS.high, name: 'High', colour: 'red' },
          { id: RISKS.medium, name: 'Medium', colour: 'orange' },
          { id: RISKS.low, name: 'Low' },
        ],
      },
      { [RISKS['no-tariff']]: null, [RISKS.rebound]: null, [RISKS['too-few']]: null, [RISKS.hype]: null },
    ],
  ]);

  /* ---- scenario 5: Edit options opens the panel of the options of the column ---- */
  const option = id => tool.locator(`.km-opt[data-option="${id}"]`);
  const options = () => tool.locator('.km-opt').evaluateAll(list => list.map(one => one.dataset.option));
  const optionsOf = table => property(table, RISKS.severity).options;
  await pick(RISKS.severity, 'Edit options');
  await shows(
    'what is open under the bar after "Edit options"',
    async () => [
      await tool.locator('.km-editor').evaluateAll(list => list.map(one => one.dataset.editor)),
      (await tool.locator('.km-editor-h b').innerText()).trim(),
    ],
    [['options'], 'Options of Severity'],
  );
  await shows('the options in the panel', options, [RISKS.high, RISKS.medium, RISKS.low]);
  /* renamed in place */
  await option(RISKS.low).locator('[data-names]').fill('Minor');
  await option(RISKS.low).locator('[data-names]').press('Enter');
  gestures++;
  await leaves('An option that is renamed', table => [optionsOf(table)[2], { id: RISKS.low, name: 'Minor' }]);
  await shows(
    'what a cell shows of an option that was renamed',
    async () => (await cell(RISKS.hype, RISKS.severity).evaluate(one => one.selectedOptions[0].textContent)).trim(),
    'Minor',
  );
  await option(RISKS.low).locator('[data-names]').fill('HIGH');
  await option(RISKS.low).locator('[data-names]').press('Enter');
  await refused('Another option is called High.');
  await shows(
    'the name of an option after one was refused',
    () => option(RISKS.low).locator('[data-names]').inputValue(),
    'Minor',
  );
  /* another colour, of the eight the concept has */
  await option(RISKS.high).locator('[data-colour]').click();
  await shows('the colours an option is given', menuLines, [
    'Default',
    'Orange',
    'Yellow',
    'Green',
    'Blue',
    'Purple',
    'Red',
    'Teal',
  ]);
  await choose('Purple');
  gestures++;
  await leaves('An option that is given another colour', table => [
    optionsOf(table)[0],
    { id: RISKS.high, name: 'High', colour: 'purple' },
  ]);
  await shows(
    'the tag of an option in its colour',
    async () => [
      await option(RISKS.high)
        .locator('.pill')
        .evaluate(tag => tag.classList.contains('c-purple')),
      await cell(RISKS.rebound, RISKS.severity).evaluate(one => one.classList.contains('c-purple')),
    ],
    [true, true],
  );
  await option(RISKS.medium).locator('[data-colour]').click();
  await choose('Default');
  gestures++;
  await leaves('An option that is given the plain colour', table => [
    optionsOf(table)[1],
    { id: RISKS.medium, name: 'Medium' },
  ]);
  /* reordered by its menu and by dragging */
  await option(RISKS.low).locator('.km-grip').click();
  await choose('Move up');
  gestures++;
  await shows('the options after "Move up"', options, [RISKS.high, RISKS.low, RISKS.medium]);
  const first = await option(RISKS.high).boundingBox();
  await drag(option(RISKS.medium).locator('.km-grip'), first.x + 20, first.y - 6);
  gestures++;
  await shows('the options after one was dragged to the top', options, [RISKS.medium, RISKS.high, RISKS.low]);
  await leaves('Options that are reordered', table => [
    optionsOf(table).map(one => one.id),
    [RISKS.medium, RISKS.high, RISKS.low],
  ]);
  /* a new one, in a colour by turns */
  await tool.locator('#km-option').fill('Critical');
  await tool.locator('#km-option').press('Enter');
  gestures++;
  /* its id is a new ShortGuid (src/core/platform/ids.ts) */
  const critical = await tool.locator('.km-opt[data-option]').nth(3).getAttribute('data-option');
  if (!/^[0-9a-z]{25}$/.test(critical ?? '')) {
    fail(`A new option has the id ${critical}, where a ShortGuid was expected.`);
  }
  await leaves('A new option', table => [optionsOf(table)[3], { id: critical, name: 'Critical', colour: 'purple' }]);
  /* an option no row uses is deleted at once, and one that rows use after a question; the rows lose the value */
  await option(critical).locator('[data-drop]').click();
  gestures++;
  await shows('the options after one that no row uses was deleted', options, [RISKS.medium, RISKS.high, RISKS.low]);
  await option(RISKS.high).locator('[data-drop]').click();
  await confirm('2 rows use High. Delete it and clear them?');
  gestures++;
  await shows('the options after one that rows use was deleted', options, [RISKS.medium, RISKS.low]);
  await leaves('An option that rows use, deleted', table => [
    [optionsOf(table).map(one => one.id), cells(table, RISKS.severity)],
    [
      [RISKS.medium, RISKS.low],
      {
        [RISKS['no-tariff']]: null,
        [RISKS.rebound]: null,
        [RISKS['too-few']]: { option: RISKS.medium },
        [RISKS.hype]: { option: RISKS.low },
      },
    ],
  ]);
  await tool.locator('#km-editor-x').click();
  await shows('what is open under the bar after the panel was closed', () => tool.locator('.km-editor').count(), 0);

  /* ---- Delete: a property that rows have a value for is deleted after a question, with what names it ---- */
  await pick(RISKS.chance, 'Delete');
  await confirm('Delete Chance and its values in 4 rows?');
  gestures++;
  await shows('the columns after a property was deleted', async () => (await columns()).includes('Chance'), false);
  await leaves('"Delete" of a property', table => [
    [
      property(table, RISKS.chance) ?? null,
      view(table).sorts,
      view(table).columns.some(one => one.property === RISKS.chance),
      cells(table, RISKS.chance),
    ],
    [
      null,
      [{ property: RISKS.severity, direction: 'descending' }],
      false,
      { [RISKS['no-tariff']]: null, [RISKS.rebound]: null, [RISKS['too-few']]: null, [RISKS.hype]: null },
    ],
  ]);

  /* ---- each gesture is one step of Undo: the last one is taken back, and the property is there again ---- */
  await undo();
  await shows('the columns after one Undo', async () => (await columns()).includes('Chance'), true);
  await leaves('One Undo after a property was deleted', table => [
    [property(table, RISKS.chance), cells(table, RISKS.chance)[RISKS.rebound]],
    [{ id: RISKS.chance, name: 'Chance', type: 'number' }, { number: 3 }],
  ]);
  return { gestures, was };
}
