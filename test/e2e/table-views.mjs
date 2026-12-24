/* The views of a knowledge table as a person works with them (spec 098, user story 2), made on the table "Risks" of
   the Smart Charging Strategy example, which is open in the page: the tabs of the views, the bar with its search, its
   settings and its items, the four editors under the bar, and the headings of the groups. The online version and a clone
   make the same gestures, so they are written once. Where the table is a file, read gives what the file holds, and
   each gesture is compared with what the definition of the designer says it leaves (definitions/designers/
   knowledge.md, "Views" and "Gestures and operations"). */
import { RISKS } from './example-ids.mjs';
import { walker } from './table-walk.mjs';

/* the rows of the example, by what they are of: how severe, the chance in 5, and whether they are handled
     no-tariff  High    2  open
     rebound    High    3  handled
     too-few    Medium  3  open
     hype       Low     4  handled */
const ALL = [RISKS['no-tariff'], RISKS.rebound, RISKS['too-few'], RISKS.hype];
/* the id of the view the walk adds, the fourth until it is moved and then the one named Open risks: a new ShortGuid
   (src/core/platform/ids.ts) */
const added = table => {
  const id = (table.views.find(one => one.name === 'Open risks') ?? table.views[3])?.id;
  return /^[0-9a-z]{25}$/.test(id ?? '') ? id : `a ShortGuid, not ${id}`;
};

/* Walks the views of the Risks table: making, renaming, sorting, filtering and grouping them, with Undo after each. */
export async function viewsOfRisks(page, { read, leave, again }) {
  /* how many steps of Undo the gestures made so far are */
  let gestures = 0;
  const { tool, fail, shows, leaves, rows, tabs, inView, chips, headings, columns, menuLines, choose, drag, undo } =
    walker(page, { read, undone: () => gestures-- });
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
    [{ id: added(table), name: 'View 4' }, added(table)],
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
  await leaves('Rename of a tab', table => [table.views[3], { id: added(table), name: 'Open risks' }]);
  await tabMenu();
  await choose('Rename');
  await tool.locator('.km-name').fill('  ');
  await tool.locator('.km-name').press('Enter');
  await page
    .locator('.toast, [data-panel="problems"] .prb > button', { hasText: 'A view has a name.' })
    .waitFor({ state: 'attached' });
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
  await shows('the rows that hold "midnight"', rows, [RISKS.rebound]);
  await page.keyboard.press('Escape');
  await tool.locator('#km-find').waitFor();
  await shows('the rows after Escape in the search', rows, ALL);
  await tool.locator('#km-find').click();
  await page.keyboard.type('PILOT');
  await shows('the rows that hold "pilot", however it is typed', rows, [RISKS['too-few']]);
  await leave();
  await tool.locator('#km-find').waitFor();
  if ((await tool.locator('.km-views .find').count()) !== 0) {
    fail('The search is still there on a table that was left.');
  }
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
  /* the editor is a popup under the button that opened it, over the table, which keeps its place */
  const [gear, editor, sheet] = await Promise.all(
    ['#km-settings', '.km-editor', '.km-sheet'].map(part => tool.locator(part).boundingBox()),
  );
  const floats = await tool.locator('.km-editor').evaluate(one => getComputedStyle(one).position);
  if (!(floats === 'fixed' && gear.y + gear.height <= editor.y + 1 && editor.y < sheet.y + sheet.height)) {
    fail(`An editor is not a popup under its button: ${JSON.stringify([floats, gear, editor, sheet])}`);
  }

  /* ---- scenario 3: conditions, and a group of conditions that match all or any, to the depth the definition allows ---- */
  const add = async (what, into, property) => {
    await tool.locator(`[data-add="${what}"][data-into="${into}"]`).click();
    if (property) {
      await choose(property);
    }
    gestures++;
  };
  await add('condition', '', 'Handled');
  await shows('the rows that are handled', rows, [RISKS.rebound, RISKS.hype]);
  await tool.locator('[data-compares="0"]').selectOption('is-not-checked');
  gestures++;
  await shows('the rows that are not handled', rows, [RISKS['no-tariff'], RISKS['too-few']]);
  await shows('what the bar says of a condition', () => chips('filter'), ['Handled is not checked']);
  await leaves('A condition', table => [
    view(table, 'Open risks').filter,
    [{ property: RISKS.handled, operator: 'is-not-checked' }],
  ]);
  await add('group', '');
  await add('condition', '1', 'Severity');
  await tool.locator('[data-value="1.0"]').selectOption({ label: 'High' });
  gestures++;
  await shows('the rows that are not handled and severe', rows, [RISKS['no-tariff']]);
  await add('condition', '1', 'Chance in 5');
  await tool.locator('[data-compares="1.1"]').selectOption('at-least');
  gestures++;
  await tool.locator('[data-value="1.1"]').fill('4');
  await tool.locator('[data-value="1.1"]').press('Enter');
  gestures++;
  await shows('the rows that are not handled, severe and likely', rows, []);
  await tool.locator('[data-match="1"]').selectOption('any');
  gestures++;
  await shows('the rows that are not handled, and severe or likely', rows, [RISKS['no-tariff']]);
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
        { property: RISKS.handled, operator: 'is-not-checked' },
        {
          match: 'any',
          conditions: [
            { property: RISKS.severity, operator: 'is', option: RISKS.high },
            { property: RISKS.chance, operator: 'at-least', number: 4 },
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
  ) {
    fail('A group of conditions on the third level does not take a condition, or takes a group.');
  }
  await tool.locator('[data-drop="1.2"]').click();
  gestures++;
  await shows('the groups of conditions after the innermost was removed', () => tool.locator('.fb-conds').count(), 2);
  /* an item of the bar opens its editor, and its × removes what it says, which one Undo takes back */
  await tool.locator('#km-editor-x').click();
  await shows('the editors that are open after one was closed', () => tool.locator('.km-editor').count(), 0);
  await tool.locator('.chip[data-says="filter"][data-at="1"] .fb-item').click();
  await tool.locator('.km-editor[data-editor="filter"]').waitFor();
  await tool.locator('.chip[data-says="filter"][data-at="1"] .fb-x').click();
  gestures++;
  await shows('what the bar says after the × of an item', () => chips('filter'), ['Handled is not checked']);
  await shows('the rows after the × of an item', rows, [RISKS['no-tariff'], RISKS['too-few']]);
  await undo();
  await shows('what the bar says after Undo of an ×', () => chips('filter'), [
    'Handled is not checked',
    'Any of 2 conditions',
  ]);
  await tool.locator('.chip[data-says="filter"][data-at="1"] .fb-x').click();
  gestures++;
  await tool.locator('.chip[data-says="filter"][data-at="0"] .fb-x').click();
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
  await shows('the rows by how severe they are', rows, [
    RISKS['no-tariff'],
    RISKS.rebound,
    RISKS['too-few'],
    RISKS.hype,
  ]);
  await sort('Chance in 5');
  await tool.locator('[data-direction="1"]').selectOption('descending');
  gestures++;
  await shows('the rows by how severe they are, then by the chance from high to low', rows, [
    RISKS.rebound,
    RISKS['no-tariff'],
    RISKS['too-few'],
    RISKS.hype,
  ]);
  await shows('what the bar says of the sorts', () => chips('sort'), ['Severity', 'Chance in 5']);
  const first = await tool.locator('.km-sort[data-key="0"]').boundingBox();
  await drag(tool.locator('.km-sort[data-key="1"] .km-grip'), first.x + 20, first.y + 2);
  gestures++;
  await shows('the rows by the chance from high to low, then by how severe they are', rows, [
    RISKS.hype,
    RISKS.rebound,
    RISKS['too-few'],
    RISKS['no-tariff'],
  ]);
  await leaves('A sort dragged before the first', table => [
    view(table, 'Open risks').sorts,
    [{ property: RISKS.chance, direction: 'descending' }, { property: RISKS.severity }],
  ]);
  /* what is dragged has a menu that does the same */
  await tool.locator('.km-sort[data-key="0"] .km-grip').click();
  await shows('the menu of a sort', menuLines, ['Move up', 'Move down', 'Remove']);
  await choose('Move down');
  gestures++;
  await shows('the rows after "Move down" of the first sort', rows, [
    RISKS.rebound,
    RISKS['no-tariff'],
    RISKS['too-few'],
    RISKS.hype,
  ]);
  await shows('what the bar says of the sorts after one was moved', () => chips('sort'), ['Severity', 'Chance in 5']);

  /* ---- the properties a view shows: each with a tick, and the one that names a row always ---- */
  await settings('columns', 'Property visibility');
  const title = tool.locator(`[data-shows="${RISKS.name}"]`);
  if (!(await title.isChecked()) || !(await title.isDisabled())) {
    fail('The tick of the property that names a row is not set for good.');
  }
  await tool.locator(`[data-shows="${RISKS.seen}"]`).click();
  gestures++;
  await shows('the columns after one was hidden', columns, [
    'Name',
    'Severity',
    'Chance in 5',
    'Threatens',
    'About',
    'Handled',
  ]);
  /* the columns that show before it are listed with it, so that it shows where it was when it shows again */
  await leaves('A column that is hidden', table => [
    view(table, 'Open risks').columns,
    [
      ...[RISKS.name, RISKS.severity, RISKS.chance, RISKS.threatens, RISKS.about, RISKS.handled].map(property => ({
        property,
      })),
      { property: RISKS.seen, visible: false },
    ],
  ]);

  /* ---- scenario 5: a view grouped by a property; a group is folded, moved up and hidden, and that is kept ---- */
  await settings('group', 'Group');
  await shows('the properties a view is grouped by', () => tool.locator('#km-group-by option').allInnerTexts(), [
    'Nothing',
    'Severity',
    'Threatens',
    'About',
    'Handled',
    'Seen in',
  ]);
  await tool.locator('#km-group-by').selectOption({ label: 'Handled' });
  gestures++;
  await shows('the groups of a view grouped by a checkbox', headings, ['Checked 2', 'Unchecked 2']);
  await shows('the rows under their groups', rows, [RISKS.rebound, RISKS.hype, RISKS['no-tariff'], RISKS['too-few']]);
  await tool.locator('tr.km-group[data-group="true"] .tw').click();
  gestures++;
  await shows('the rows with a group folded', rows, [RISKS['no-tariff'], RISKS['too-few']]);
  await shows('the groups with one folded', headings, ['Checked 2', 'Unchecked 2']);
  await tool.locator('tr.km-group[data-group="false"] [data-move="up"]').click();
  gestures++;
  await shows('the groups after one was moved up', headings, ['Unchecked 2', 'Checked 2']);
  await leaves('A group folded and one moved up', table => [
    (({ groupBy, collapsed, groupOrder }) => ({ groupBy, collapsed, groupOrder }))(view(table, 'Open risks')),
    { groupBy: RISKS.handled, collapsed: ['true'], groupOrder: ['false', 'true'] },
  ]);
  await tool.locator('tr.km-group[data-group="true"] [data-move="hide"]').click();
  gestures++;
  await shows('the groups after one was hidden', headings, ['Unchecked 2']);
  /* a click in the table closes the popup of the editor, which opens again from the settings */
  await shows('the editors that are open after a click in the table', () => tool.locator('.km-editor').count(), 0);
  await settings('group', 'Group');
  if (await tool.locator('[data-group-shows="true"]').isChecked()) {
    fail('The editor of the grouping still has the tick of a group that is hidden.');
  }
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
  await shows('the rows of a view that is opened again, with its folded group', rows, [
    RISKS['no-tariff'],
    RISKS['too-few'],
  ]);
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
  await leaves('"Move right" of a tab', table => [table.activeView, added(table)]);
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
  if ((await page.locator('body > .menu > .mi.dis').count()) !== 2) {
    fail('The only view is offered to be moved among the tabs.');
  }
  await page.keyboard.press('Escape');
  await leaves('Delete of every view but one', table => [
    [table.views.map(one => one.id), table.activeView],
    [[RISKS['all-risks']], undefined],
  ]);
  return { gestures, was };
}
