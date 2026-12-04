/* The views of a knowledge table as a person works with them (spec 098, user story 2), made on the table "Risks" of
   the Smart Charging Strategy example, which is open in the page: the tabs of the views, the bar with its search, its
   settings and its items, the four editors under the bar, and the headings of the groups. The showcase and a clone
   make the same gestures, so they are written once. Where the table is a file, read gives what the file holds, and
   each gesture is compared with what the definition of the designer says it leaves (definitions/designers/
   knowledge.md, "Views" and "Gestures and operations"). */

/* the rows of the example, by what they are of: how severe, the chance in 5, and whether they are handled
     no-tariff  High    2  open
     rebound    High    3  handled
     too-few    Medium  3  open
     hype       Low     4  handled */
const ALL = ['no-tariff', 'rebound', 'too-few', 'hype'];
const SOON = 1000;
const same = (one, other) => JSON.stringify(one) === JSON.stringify(other);

export async function viewsOfRisks(page, { read, leave, again }) {
  /* how many steps of Undo the gestures made so far are */
  let gestures = 0;
  const tool = page.locator('#doc .tool');
  const fail = what => {
    throw new Error(what);
  };
  /* waits until the page shows something as it is expected, and says what it shows where it does not */
  const shows = async (what, now, expected, within = 3000) => {
    const until = Date.now() + within;
    for (;;) {
      const is = await now();
      if (same(is, expected)) return;
      if (Date.now() > until) fail(`${what}: ${JSON.stringify(is)} where ${JSON.stringify(expected)} was expected`);
      await new Promise(next => setTimeout(next, 25));
    }
  };
  /* what a gesture leaves in the file of the table, where it has one: of(table) gives what is there and what the
     definition says is there */
  const leaves = async (what, of) => {
    if (!read) return;
    const until = Date.now() + SOON;
    for (;;) {
      const [is, expected] = of(await read());
      if (same(is, expected)) return;
      if (Date.now() > until)
        fail(
          `${what} leaves ${JSON.stringify(is)} in the file within ${SOON} ms, where the definition says ${JSON.stringify(expected)}`,
        );
      await new Promise(next => setTimeout(next, 25));
    }
  };
  const rows = () =>
    tool.locator('tbody tr[data-el]').evaluateAll(list => list.map(line => line.dataset.el.replace(/^r\./, '')));
  const tabs = async () => (await tool.locator('.km-view').allInnerTexts()).map(name => name.trim());
  const inView = async () => (await tool.locator('.km-view.on').innerText()).trim();
  const chips = async says =>
    (await tool.locator(`.km-views .chip[data-says="${says}"]`).allInnerTexts()).map(words => words.trim());
  const headings = () =>
    tool
      .locator('tr.km-group')
      .evaluateAll(list =>
        list.map(
          heading =>
            `${heading.querySelector('.km-label, .pill, .km-none').textContent.trim()} ${heading.querySelector('.km-count').textContent.trim()}`,
        ),
      );
  const columns = async () => (await tool.locator('thead th').allInnerTexts()).map(name => name.trim());
  const menuLines = async () =>
    (await page.locator('body > .menu > .mi').allInnerTexts()).map(line => line.trim()).filter(Boolean);
  const choose = name =>
    page
      .locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${name}")`) })
      .first()
      .click();
  /* the menu of the view that shows, by a press on its tab */
  const tabMenu = async () => {
    await tool.locator('.km-view.on').click();
    await page.locator('body > .menu').waitFor();
  };
  /* another view by a press on its tab: the table is left in it, which is an edit */
  const show = async name => {
    await tool.locator('.km-view', { hasText: new RegExp(`^\\s*${name}\\s*$`) }).click();
    await shows('the view the table is in', inView, name);
    gestures++;
  };
  /* an editor of the view, from the settings control: the only one that is open then */
  const settings = async (editor, label) => {
    await tool.locator('#km-settings').click();
    await choose(label);
    await shows(
      `the editors that are open after ${label} was chosen`,
      () => tool.locator('.km-editor').evaluateAll(list => list.map(one => one.dataset.editor)),
      [editor],
    );
  };
  const drag = async (from, x, y) => {
    const box = await from.boundingBox();
    const [fromX, fromY] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.move(fromX, fromY);
    await page.mouse.down();
    await page.mouse.move((fromX + x) / 2, (fromY + y) / 2, { steps: 3 });
    await page.mouse.move(x, y, { steps: 3 });
    await page.mouse.up();
  };
  /* Undo with nothing that is typed in having the focus, so that it is the IDE's */
  const undo = async () => {
    await page.evaluate(() => document.activeElement?.blur?.());
    await page.keyboard.press('Control+z');
    gestures--;
  };
  const view = (table, name) => table.views.find(one => one.name === name);

  const was = read ? await read() : undefined;
  await shows('the views of the table at first', tabs, ['All risks', 'Open', 'High']);
  await shows('the rows of the table at first', async () => [...(await rows())].sort(), [...ALL].sort());

  /* ---- scenario 1: the + after the tabs adds a view and shows it; the tab of the view that shows opens its menu ---- */
  await tool.locator('#km-view').click();
  gestures++;
  await shows('the view the table is in after +', inView, 'View 4');
  await shows('the views after +', tabs, ['All risks', 'Open', 'High', 'View 4']);
  await shows('the rows of a new view, which has no settings', rows, ALL);
  await leaves('The + after the tabs', table => [
    [table.views[3], table.activeView],
    [{ id: 'view4', name: 'View 4' }, 'view4'],
  ]);
  await tabMenu();
  await shows('the menu of the tab of the view that shows', menuLines, [
    'Rename',
    'Duplicate',
    'Move left',
    'Move right',
    'Delete',
  ]);
  /* a name is edited in its tab, and one that is no name is refused with the reason and changes nothing */
  await choose('Rename');
  await tool.locator('.km-name').fill('Open risks');
  await tool.locator('.km-name').press('Enter');
  gestures++;
  await shows('the views after a view was named in its tab', tabs, ['All risks', 'Open', 'High', 'Open risks']);
  await leaves('Rename of a tab', table => [table.views[3], { id: 'view4', name: 'Open risks' }]);
  await tabMenu();
  await choose('Rename');
  await tool.locator('.km-name').fill('  ');
  await tool.locator('.km-name').press('Enter');
  await page.locator('.toast', { hasText: 'A view has a name.' }).waitFor();
  await shows('the views after a name that is none was refused', tabs, ['All risks', 'Open', 'High', 'Open risks']);
  /* and a name that is left with Escape is not taken */
  await tabMenu();
  await choose('Rename');
  await tool.locator('.km-name').fill('Something else');
  await tool.locator('.km-name').press('Escape');
  await shows('the views after a name was left with Escape', tabs, ['All risks', 'Open', 'High', 'Open risks']);

  /* ---- scenario 6: the search shows the rows that hold what is typed, Escape clears it, it is gone when the table is
     left, and nothing of it is written ---- */
  const unsearched = read ? await read() : undefined;
  await tool.locator('#km-find').click();
  await page.keyboard.type('midnight');
  await shows('the rows that hold "midnight"', rows, ['rebound']);
  await page.keyboard.press('Escape');
  await tool.locator('#km-find').waitFor();
  await shows('the rows after Escape in the search', rows, ALL);
  await tool.locator('#km-find').click();
  await page.keyboard.type('PILOT');
  await shows('the rows that hold "pilot", however it is typed', rows, ['too-few']);
  await leave();
  await tool.locator('#km-find').waitFor();
  if ((await tool.locator('.km-views .find').count()) !== 0)
    fail('The search is still there on a table that was left.');
  await shows('the rows of a table that was left while it was searched', rows, ALL);
  await shows('the view a table that was left opens in', inView, 'Open risks');
  await leaves('A search', table => [table, unsearched]);

  /* ---- scenario 2: the settings control lists the four editors, and each opens under the bar, one at a time ---- */
  await tool.locator('#km-settings').click();
  await shows('what the settings control lists', menuLines, ['Property visibility', 'Filter', 'Sort', 'Group']);
  await page.keyboard.press('Escape');
  await settings('columns', 'Property visibility');
  await settings('sort', 'Sort');
  await settings('group', 'Group');
  await settings('filter', 'Filter');
  /* the editor is under the bar, and over the table */
  const [bar, editor, sheet] = await Promise.all(
    ['.km-views', '.km-editor', '.km-sheet'].map(part => tool.locator(part).boundingBox()),
  );
  if (!(bar.y + bar.height <= editor.y + 1 && editor.y + editor.height <= sheet.y + 1))
    fail(`An editor is not between the bar and the table: ${JSON.stringify([bar, editor, sheet])}`);

  /* ---- scenario 3: conditions, and a group of conditions that match all or any, to the depth the definition allows ---- */
  const add = async (what, into, property) => {
    await tool.locator(`[data-add="${what}"][data-into="${into}"]`).click();
    if (property) await choose(property);
    gestures++;
  };
  await add('condition', '', 'Handled');
  await shows('the rows that are handled', rows, ['rebound', 'hype']);
  await tool.locator('[data-compares="0"]').selectOption('is-not-checked');
  gestures++;
  await shows('the rows that are not handled', rows, ['no-tariff', 'too-few']);
  await shows('what the bar says of a condition', () => chips('filter'), ['Handled is not checked']);
  await leaves('A condition', table => [
    view(table, 'Open risks').filter,
    [{ property: 'handled', operator: 'is-not-checked' }],
  ]);
  await add('group', '');
  await add('condition', '1', 'Severity');
  await tool.locator('[data-value="1.0"]').selectOption({ label: 'High' });
  gestures++;
  await shows('the rows that are not handled and severe', rows, ['no-tariff']);
  await add('condition', '1', 'Chance in 5');
  await tool.locator('[data-compares="1.1"]').selectOption('at-least');
  gestures++;
  await tool.locator('[data-value="1.1"]').fill('4');
  await tool.locator('[data-value="1.1"]').press('Enter');
  gestures++;
  await shows('the rows that are not handled, severe and likely', rows, []);
  await tool.locator('[data-match="1"]').selectOption('any');
  gestures++;
  await shows('the rows that are not handled, and severe or likely', rows, ['no-tariff']);
  await tool.locator('[data-match=""]').selectOption('any');
  gestures++;
  await shows('the rows that are not handled, or severe, or likely', rows, ALL);
  await shows('what the bar says of a group of conditions', () => chips('filter'), [
    'Handled is not checked',
    'Any of 2 conditions',
  ]);
  await leaves('A filter with a group', table => [
    [view(table, 'Open risks').filterMatch, view(table, 'Open risks').filter],
    [
      'any',
      [
        { property: 'handled', operator: 'is-not-checked' },
        {
          match: 'any',
          conditions: [
            { property: 'severity', operator: 'is', option: 'high' },
            { property: 'chance', operator: 'at-least', number: 4 },
          ],
        },
      ],
    ],
  ]);
  /* a group in a group is the third level, and the last: it takes a condition and no group */
  await add('group', '1');
  await tool.locator('[data-conds="1.2"]').waitFor();
  if (
    (await tool.locator('[data-add="condition"][data-into="1.2"]').count()) !== 1 ||
    (await tool.locator('[data-add="group"][data-into="1.2"]').count()) !== 0
  )
    fail('A group of conditions on the third level does not take a condition, or takes a group.');
  await tool.locator('[data-drop="1.2"]').click();
  gestures++;
  await shows('the groups of conditions after the innermost was removed', () => tool.locator('.km-conds').count(), 2);
  /* an item of the bar opens its editor, and its × removes what it says, which one Undo takes back */
  await tool.locator('#km-editor-x').click();
  await shows('the editors that are open after one was closed', () => tool.locator('.km-editor').count(), 0);
  await tool.locator('.chip[data-says="filter"][data-at="1"] .km-item').click();
  await tool.locator('.km-editor[data-editor="filter"]').waitFor();
  await tool.locator('.chip[data-says="filter"][data-at="1"] .km-x').click();
  gestures++;
  await shows('what the bar says after the × of an item', () => chips('filter'), ['Handled is not checked']);
  await shows('the rows after the × of an item', rows, ['no-tariff', 'too-few']);
  await undo();
  await shows('what the bar says after Undo of an ×', () => chips('filter'), [
    'Handled is not checked',
    'Any of 2 conditions',
  ]);
  await tool.locator('.chip[data-says="filter"][data-at="1"] .km-x').click();
  gestures++;
  await tool.locator('.chip[data-says="filter"][data-at="0"] .km-x').click();
  gestures++;
  await shows('what the bar says with no condition left', () => chips('filter'), []);
  await shows('the rows with no condition left', rows, ALL);

  /* ---- scenario 4: several sorts, the first first, reordered by dragging and by the menu of a sort ---- */
  await settings('sort', 'Sort');
  const sort = async property => {
    await tool.locator('[data-add="sort"]').click();
    await choose(property);
    gestures++;
  };
  await sort('Severity');
  await shows('the rows by how severe they are', rows, ['no-tariff', 'rebound', 'too-few', 'hype']);
  await sort('Chance in 5');
  await tool.locator('[data-direction="1"]').selectOption('descending');
  gestures++;
  await shows('the rows by how severe they are, then by the chance from high to low', rows, [
    'rebound',
    'no-tariff',
    'too-few',
    'hype',
  ]);
  await shows('what the bar says of the sorts', () => chips('sort'), ['Severity', 'Chance in 5']);
  const first = await tool.locator('.km-sort[data-key="0"]').boundingBox();
  await drag(tool.locator('.km-sort[data-key="1"] .km-grip'), first.x + 20, first.y + 2);
  gestures++;
  await shows('the rows by the chance from high to low, then by how severe they are', rows, [
    'hype',
    'rebound',
    'too-few',
    'no-tariff',
  ]);
  await leaves('A sort dragged before the first', table => [
    view(table, 'Open risks').sorts,
    [{ property: 'chance', direction: 'descending' }, { property: 'severity' }],
  ]);
  /* what is dragged has a menu that does the same */
  await tool.locator('.km-sort[data-key="0"] .km-grip').click();
  await shows('the menu of a sort', menuLines, ['Move up', 'Move down', 'Remove']);
  await choose('Move down');
  gestures++;
  await shows('the rows after "Move down" of the first sort', rows, ['rebound', 'no-tariff', 'too-few', 'hype']);
  await shows('what the bar says of the sorts after one was moved', () => chips('sort'), ['Severity', 'Chance in 5']);

  /* ---- the properties a view shows: each with a tick, and the one that names a row always ---- */
  await settings('columns', 'Property visibility');
  const title = tool.locator('[data-shows="name"]');
  if (!(await title.isChecked()) || !(await title.isDisabled()))
    fail('The tick of the property that names a row is not set for good.');
  await tool.locator('[data-shows="seen"]').click();
  gestures++;
  await shows('the columns after one was hidden', columns, [
    'Name',
    'Severity',
    'Chance in 5',
    'Threatens',
    'About',
    'Handled',
  ]);
  await leaves('A column that is hidden', table => [
    view(table, 'Open risks').columns,
    [{ property: 'seen', visible: false }],
  ]);

  /* ---- scenario 5: a view grouped by a property; a group is folded, moved up and hidden, and that is kept ---- */
  await settings('group', 'Group');
  await shows('the properties a view is grouped by', () => tool.locator('#km-group-by option').allInnerTexts(), [
    'Nothing',
    'Severity',
    'Threatens',
    'About',
    'Handled',
  ]);
  await tool.locator('#km-group-by').selectOption({ label: 'Handled' });
  gestures++;
  await shows('the groups of a view grouped by a checkbox', headings, ['Checked 2', 'Unchecked 2']);
  await shows('the rows under their groups', rows, ['rebound', 'hype', 'no-tariff', 'too-few']);
  await tool.locator('tr.km-group[data-group="true"] .tw').click();
  gestures++;
  await shows('the rows with a group folded', rows, ['no-tariff', 'too-few']);
  await shows('the groups with one folded', headings, ['Checked 2', 'Unchecked 2']);
  await tool.locator('tr.km-group[data-group="false"] [data-move="up"]').click();
  gestures++;
  await shows('the groups after one was moved up', headings, ['Unchecked 2', 'Checked 2']);
  await leaves('A group folded and one moved up', table => [
    (({ groupBy, collapsed, groupOrder }) => ({ groupBy, collapsed, groupOrder }))(view(table, 'Open risks')),
    { groupBy: 'handled', collapsed: ['true'], groupOrder: ['false', 'true'] },
  ]);
  await tool.locator('tr.km-group[data-group="true"] [data-move="hide"]').click();
  gestures++;
  await shows('the groups after one was hidden', headings, ['Unchecked 2']);
  if (await tool.locator('[data-group-shows="true"]').isChecked())
    fail('The editor of the grouping still has the tick of a group that is hidden.');
  await leaves('A group hidden', table => [view(table, 'Open risks').hiddenGroups, ['true']]);
  await tool.locator('#km-show-all').click();
  gestures++;
  await shows('the groups after every hidden group shows again', headings, ['Unchecked 2', 'Checked 2']);
  await leaves('Showing every hidden group again', table => [view(table, 'Open risks').hiddenGroups, undefined]);
  /* a group has a place in the editor too, by a menu */
  await tool.locator('.km-grp[data-key="true"] .km-grip').click();
  await shows('the menu of a group in the editor', menuLines, ['Move up', 'Move down']);
  await choose('Move up');
  gestures++;
  await shows('the groups after one was moved up in the editor', headings, ['Checked 2', 'Unchecked 2']);
  await tool.locator('#km-hide-empty').click();
  gestures++;
  await leaves('Hiding empty groups', table => [view(table, 'Open risks').hideEmptyGroups, true]);
  await tool.locator('#km-editor-x').click();
  /* it is kept with the view: the table is as it was left when it is come back to */
  await (again ?? leave)();
  await shows('the view a table opens in again', inView, 'Open risks');
  await shows('the groups of a view that is opened again', headings, ['Checked 2', 'Unchecked 2']);
  await shows('the rows of a view that is opened again, with its folded group', rows, ['no-tariff', 'too-few']);
  await shows('the columns of a view that is opened again', async () => (await columns()).includes('Seen in'), false);

  /* ---- the tabs: dragged to another place, moved by the menu, duplicated and deleted ---- */
  const start = await tool.locator('.km-view').first().boundingBox();
  await drag(tool.locator('.km-view.on'), start.x + 3, start.y + start.height / 2);
  gestures++;
  await shows('the views after a tab was dragged before the first', tabs, ['Open risks', 'All risks', 'Open', 'High']);
  await shows('the view the table is in after its tab was dragged', inView, 'Open risks');
  /* the first view is the one a table without the key is in */
  await leaves('A tab dragged before the first', table => [
    [table.views.map(one => one.name), table.activeView],
    [['Open risks', 'All risks', 'Open', 'High'], undefined],
  ]);
  await tabMenu();
  await choose('Move right');
  gestures++;
  await shows('the views after "Move right" of a tab', tabs, ['All risks', 'Open risks', 'Open', 'High']);
  await leaves('"Move right" of a tab', table => [table.activeView, 'view4']);
  await tabMenu();
  await choose('Duplicate');
  gestures++;
  await shows('the views after one was duplicated', tabs, [
    'All risks',
    'Open risks',
    'Open risks copy',
    'Open',
    'High',
  ]);
  await shows('the view the table is in after one was duplicated', inView, 'Open risks');
  /* the copy holds every setting of the original */
  await leaves('Duplicate of a tab', table => [
    { ...view(table, 'Open risks copy'), id: '', name: '' },
    { ...view(table, 'Open risks'), id: '', name: '' },
  ]);
  await show('Open risks copy');
  await shows('the groups of the copy of a view', headings, ['Checked 2', 'Unchecked 2']);
  await tabMenu();
  await choose('Delete');
  gestures++;
  /* where the table was left in the view that goes, it is in the first */
  await shows('the views after one was deleted', tabs, ['All risks', 'Open risks', 'Open', 'High']);
  await shows('the view the table is in after its view was deleted', inView, 'All risks');
  /* Delete is not offered on the only view */
  for (const name of ['High', 'Open', 'Open risks']) {
    await show(name);
    await tabMenu();
    await choose('Delete');
    gestures++;
    await shows(`the view the table is in after ${name} was deleted`, inView, 'All risks');
  }
  await shows('the views with one left', tabs, ['All risks']);
  await tabMenu();
  await shows('the menu of the tab of the only view', menuLines, ['Rename', 'Duplicate', 'Move left', 'Move right']);
  if ((await page.locator('body > .menu > .mi.dis').count()) !== 2)
    fail('The only view is offered to be moved among the tabs.');
  await page.keyboard.press('Escape');
  await leaves('Delete of every view but one', table => [
    [table.views.map(one => one.id), table.activeView],
    [['all-risks'], undefined],
  ]);
  return { gestures, was };
}
