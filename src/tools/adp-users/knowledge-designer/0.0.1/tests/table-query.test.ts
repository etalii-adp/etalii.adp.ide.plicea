/* What a view of a knowledge table shows (spec 098, FR-013, FR-015, FR-016, FR-024): the rows its filter keeps and the
   search finds, in the order its sorts give, under the groups of its grouping, and its columns; each as the definition
   says (definitions/designers/knowledge.md, "Values" and "Views"). What names a property that is gone is left out,
   and nothing is removed. */
import assert from 'node:assert/strict';
import { fromEtaliiAdp } from '../../../../../../test/support/for-tools';
import { test } from 'node:test';
import type {
  KnowledgeTableDocument,
  TableCalculation,
  TableFilter,
  TableOperator,
  TablePropertyKind,
  TableSort,
  TableView,
} from '../document';
import { calculated, calculationsOf, columnsIn } from '../format/query';
import { nth, present } from '../../../../../core/platform/present';
import { DRAWN_WHOLE, drawnOf, type Named } from '../format/query/values';
import { comparisonsOf, rowsIn } from '../format/query/rows';
import { groupable, groupsIn, nestedIn } from '../format/query/groups';

/* a table with a property of every type, and rows that have and lack a value for each */
const risks = (): KnowledgeTableDocument => ({
  properties: [
    { id: 'name', name: 'Name', type: 'text', title: true },
    {
      id: 'severity',
      name: 'Severity',
      type: 'selection',
      options: [
        { id: 'high', name: 'High', colour: 'red' },
        { id: 'medium', name: 'Medium', colour: 'orange' },
        { id: 'low', name: 'Low' },
      ],
    },
    {
      id: 'tags',
      name: 'Tags',
      type: 'multipleSelection',
      options: [
        { id: 'billing', name: 'Billing' },
        { id: 'grid', name: 'Grid' },
        { id: 'law', name: 'Law' },
      ],
    },
    { id: 'chance', name: 'Chance in 5', type: 'number' },
    { id: 'handled', name: 'Handled', type: 'checkbox' },
    { id: 'seen', name: 'First seen', type: 'date' },
    { id: 'at', name: 'At', type: 'time' },
    { id: 'when', name: 'Reported', type: 'dateTime' },
    { id: 'threatens', name: 'Threatens', type: 'relation' },
    { id: 'decided', name: 'Decided in', type: 'relation', target: 'decisions' },
    { id: 'about', name: 'About', type: 'relation', target: 'project' },
  ],
  views: [{ id: 'all', name: 'All' }],
  rows: [
    {
      id: 'r1',
      cells: [
        { property: 'name', text: 'No tariff by the hour' },
        { property: 'severity', option: 'high' },
        { property: 'tags', options: [{ option: 'law' }, { option: 'billing' }] },
        { property: 'chance', number: 2 },
        { property: 'seen', date: '2026-03-01' },
        { property: 'at', time: '09:30' },
        { property: 'when', dateTime: '2026-10-08T09:30:00+02:00' },
        { property: 'threatens', rows: [{ row: 'r2' }, { row: 'r3' }] },
        { property: 'decided', rows: [{ row: 'd2' }] },
        { property: 'about', rows: [{ row: 'i1' }] },
      ],
    },
    {
      id: 'r2',
      cells: [
        { property: 'name', text: 'meters report late' },
        { property: 'severity', option: 'low' },
        { property: 'tags', options: [{ option: 'grid' }] },
        { property: 'chance', number: 4 },
        { property: 'handled', checked: true },
        { property: 'seen', date: '2026-01-15' },
        { property: 'at', time: '14:00:30' },
        { property: 'when', dateTime: '2026-10-08T08:00:00Z' },
        { property: 'threatens', rows: [{ row: 'r3' }] },
        { property: 'decided', rows: [{ row: 'd1' }, { row: 'gone' }] },
      ],
    },
    {
      id: 'r3',
      cells: [
        { property: 'name', text: 'Outage map is stale' },
        { property: 'severity', option: 'medium' },
        { property: 'chance', number: 4 },
        { property: 'seen', date: '2026-03-01' },
        { property: 'about', rows: [{ row: 'i2' }] },
      ],
    },
    {
      id: 'r4',
      cells: [
        { property: 'name', text: 'billing run fails' },
        { property: 'tags', options: [{ option: 'billing' }] },
        { property: 'handled', checked: true },
        { property: 'at', time: '09:30:00' },
      ],
    },
    {
      id: 'r5',
      cells: [
        { property: 'severity', option: 'high' },
        { property: 'chance', number: 0 },
      ],
    },
  ],
});
/* what the table names outside itself: the rows of another table by their titles, and items by their names */
const named: Named = {
  row: (property, id) =>
    property.target === 'decisions' ? { d1: 'Tariff by the day', d2: 'Ask the regulator' }[id] : undefined,
  item: id => ({ i1: 'Tariffs', i2: 'Outages' })[id],
};
/* the ids of the rows a view with these settings shows */
const shows = (settings: Partial<TableView>, search = '', doc = risks()): string[] =>
  rowsIn(doc, { id: 'v', name: 'V', ...settings }, search, named).map(row => row.id);
const filtered = (...filter: TableFilter[]): string[] => shows({ filter });
const sorted = (...sorts: TableSort[]): string[] => shows({ sorts });
const EVERY = ['r1', 'r2', 'r3', 'r4', 'r5'];

test('the comparisons of each type are the ones the definition gives it, and every type has the two of emptiness', () => {
  const definition = fromEtaliiAdp('definitions/designers/knowledge.md');
  const table = definition.slice(definition.indexOf('\n## Values'), definition.indexOf('\nEvery type also offers'));
  const given = new Map<string, string[]>();
  for (const line of table.split('\n').filter(one => /^\| [A-Z]/.test(one) && !one.startsWith('| Type'))) {
    const cells = line.split('|').map(cell => cell.trim());
    const type = /\(`(\w+)`\)/.exec(nth(cells, 1))?.[1];
    assert.ok(type, line);
    given.set(type, cells[5] === 'as date' ? (given.get('date') ?? []) : nth(cells, 5).split(', '));
  }
  assert.deepEqual(
    [...given.keys()],
    ['text', 'number', 'checkbox', 'date', 'dateTime', 'time', 'selection', 'multipleSelection', 'relation'],
  );
  for (const [type, comparisons] of given) {
    assert.deepEqual(
      comparisonsOf(type as TablePropertyKind),
      [...comparisons, 'is-empty', 'is-not-empty'],
      `the comparisons of ${type}`,
    );
  }
});

test('a view without settings shows every row, in the order of the table', () => {
  assert.deepEqual(shows({}), EVERY);
  assert.deepEqual(
    rowsIn(risks(), undefined).map(row => row.id),
    EVERY,
  );
});

test('the search shows only the rows with a value that holds the typed text', () => {
  /* ignoring case and the space around it */
  assert.deepEqual(shows({}, '  BY THE Hour '), ['r1']);
  /* in any of its values: the first names a tariff, and the second is decided in what does */
  assert.deepEqual(shows({}, 'tariff'), ['r1', 'r2']);
  /* an option by its name */
  assert.deepEqual(shows({}, 'grid'), ['r2']);
  assert.deepEqual(shows({}, 'High'), ['r1', 'r5']);
  /* a related row by its title, of this table and of another, and an item by its name */
  assert.deepEqual(shows({}, 'stale'), ['r1', 'r2', 'r3']);
  assert.deepEqual(shows({}, 'regulator'), ['r1']);
  assert.deepEqual(shows({}, 'outages'), ['r3']);
  /* a number and a date as they are written */
  assert.deepEqual(shows({}, '2026-01'), ['r2']);
  assert.deepEqual(shows({}, 'nothing has this'), []);
  /* with a filter, the rows that pass both */
  assert.deepEqual(shows({ filter: [{ property: 'handled', operator: 'is-checked' }] }, 'billing'), ['r4']);
});

test('the filter of a text compares ignoring case', () => {
  const by = (operator: TableOperator, text: string): string[] => filtered({ property: 'name', operator, text });
  assert.deepEqual(by('is', 'METERS REPORT LATE'), ['r2']);
  assert.deepEqual(by('is-not', 'meters report late'), ['r1', 'r3', 'r4', 'r5']);
  assert.deepEqual(by('contains', 'TA'), ['r1', 'r3']);
  assert.deepEqual(by('does-not-contain', 'ta'), ['r2', 'r4', 'r5']);
  assert.deepEqual(by('starts-with', 'no '), ['r1']);
  assert.deepEqual(by('ends-with', 'Late'), ['r2']);
});

test('the filter of a number compares numbers; a row without one passes only what says it differs', () => {
  const by = (operator: TableOperator, number: number): string[] => filtered({ property: 'chance', operator, number });
  assert.deepEqual(by('equals', 4), ['r2', 'r3']);
  assert.deepEqual(by('does-not-equal', 4), ['r1', 'r4', 'r5']);
  assert.deepEqual(by('greater-than', 0), ['r1', 'r2', 'r3']);
  assert.deepEqual(by('less-than', 2), ['r5']);
  assert.deepEqual(by('at-least', 2), ['r1', 'r2', 'r3']);
  assert.deepEqual(by('at-most', 2), ['r1', 'r5']);
  /* a condition that compares with nothing yet keeps no row */
  assert.deepEqual(filtered({ property: 'chance', operator: 'equals' }), []);
});

test('the filter of a checkbox, a selection, a multiple selection and a relation', () => {
  assert.deepEqual(filtered({ property: 'handled', operator: 'is-checked' }), ['r2', 'r4']);
  assert.deepEqual(filtered({ property: 'handled', operator: 'is-not-checked' }), ['r1', 'r3', 'r5']);
  assert.deepEqual(filtered({ property: 'severity', operator: 'is', option: 'high' }), ['r1', 'r5']);
  assert.deepEqual(filtered({ property: 'severity', operator: 'is-not', option: 'high' }), ['r2', 'r3', 'r4']);
  assert.deepEqual(filtered({ property: 'tags', operator: 'contains', options: [{ option: 'billing' }] }), [
    'r1',
    'r4',
  ]);
  assert.deepEqual(filtered({ property: 'tags', operator: 'does-not-contain', options: [{ option: 'billing' }] }), [
    'r2',
    'r3',
    'r5',
  ]);
  assert.deepEqual(filtered({ property: 'threatens', operator: 'contains', rows: [{ row: 'r3' }] }), ['r1', 'r2']);
  assert.deepEqual(filtered({ property: 'threatens', operator: 'does-not-contain', rows: [{ row: 'r3' }] }), [
    'r3',
    'r4',
    'r5',
  ]);
});

test('the filter of a date, a time and a date and time compares moments; a row without one passes none', () => {
  const seen = (operator: TableOperator, date: string): string[] => filtered({ property: 'seen', operator, date });
  assert.deepEqual(seen('is', '2026-03-01'), ['r1', 'r3']);
  assert.deepEqual(seen('is-before', '2026-03-01'), ['r2']);
  assert.deepEqual(seen('is-after', '2026-01-15'), ['r1', 'r3']);
  assert.deepEqual(seen('is-on-or-before', '2026-01-15'), ['r2']);
  assert.deepEqual(seen('is-on-or-after', '2026-01-16'), ['r1', 'r3']);
  /* a time with and without its seconds is the same moment */
  assert.deepEqual(filtered({ property: 'at', operator: 'is', time: '09:30' }), ['r1', 'r4']);
  assert.deepEqual(filtered({ property: 'at', operator: 'is-after', time: '09:30' }), ['r2']);
  /* a date and time by its instant, whatever offset it is written with: 09:30+02:00 is before 08:00Z */
  const when = (operator: TableOperator): string[] =>
    filtered({ property: 'when', operator, dateTime: '2026-10-08T10:00:00+02:00' });
  assert.deepEqual(when('is-before'), ['r1']);
  assert.deepEqual(when('is'), ['r2']);
  assert.deepEqual(when('is-on-or-before'), ['r1', 'r2']);
  assert.deepEqual(filtered({ property: 'seen', operator: 'is-before' }), []);
});

test('every type is empty or not', () => {
  const empty: Record<string, string[]> = {
    name: ['r5'],
    severity: ['r4'],
    tags: ['r3', 'r5'],
    chance: ['r4'],
    handled: ['r1', 'r3', 'r5'],
    seen: ['r4', 'r5'],
    at: ['r3', 'r5'],
    when: ['r3', 'r4', 'r5'],
    threatens: ['r3', 'r4', 'r5'],
    about: ['r2', 'r4', 'r5'],
  };
  for (const [property, rows] of Object.entries(empty)) {
    assert.deepEqual(filtered({ property, operator: 'is-empty' }), rows, `${property} is empty`);
    assert.deepEqual(
      filtered({ property, operator: 'is-not-empty' }),
      EVERY.filter(row => !rows.includes(row)),
      `${property} is not empty`,
    );
  }
});

test('conditions and groups of conditions match all or any, to three levels', () => {
  const few: TableFilter[] = [
    { property: 'chance', operator: 'at-least', number: 2 },
    { property: 'handled', operator: 'is-checked' },
  ];
  assert.deepEqual(shows({ filter: few }), ['r2']);
  assert.deepEqual(shows({ filter: few, filterMatch: 'any' }), ['r1', 'r2', 'r3', 'r4']);
  /* high, and either without a chance or about the law */
  const group: TableFilter = {
    match: 'any',
    conditions: [
      { property: 'chance', operator: 'equals', number: 0 },
      { property: 'tags', operator: 'contains', options: [{ option: 'law' }] },
    ],
  };
  assert.deepEqual(filtered({ property: 'severity', operator: 'is', option: 'high' }, group), ['r1', 'r5']);
  /* either handled, or: of chance 4 and (seen in January or of medium severity) */
  assert.deepEqual(
    shows({
      filterMatch: 'any',
      filter: [
        { property: 'handled', operator: 'is-checked' },
        {
          match: 'all',
          conditions: [
            { property: 'chance', operator: 'equals', number: 4 },
            {
              match: 'any',
              conditions: [
                { property: 'seen', operator: 'is-before', date: '2026-02-01' },
                { property: 'severity', operator: 'is', option: 'medium' },
              ],
            },
          ],
        },
      ],
    }),
    ['r2', 'r3', 'r4'],
  );
  /* a group without a condition keeps every row */
  assert.deepEqual(filtered({ match: 'any', conditions: [] }), EVERY);
});

test('a condition that names a property that is gone is left out, and stays in the view', () => {
  const doc = risks();
  const was = structuredClone(doc);
  const filter: TableFilter[] = [
    { property: 'gone', operator: 'is', text: 'x' },
    { property: 'handled', operator: 'is-checked' },
  ];
  assert.deepEqual(shows({ filter }, '', doc), ['r2', 'r4']);
  assert.deepEqual(shows({ filter: [nth(filter, 0)] }, '', doc), EVERY);
  assert.deepEqual(shows({ filter: [nth(filter, 0)], filterMatch: 'any' }, '', doc), EVERY);
  assert.deepEqual(doc, was);
});

test('each type sorts in its order, and a row without a value is last in both directions', () => {
  const both = (property: string, up: string[], down: string[]): void => {
    assert.deepEqual(sorted({ property }), up, `by ${property}`);
    assert.deepEqual(sorted({ property, direction: 'descending' }), down, `by ${property}, descending`);
  };
  /* a text ignoring case */
  both('name', ['r4', 'r2', 'r1', 'r3', 'r5'], ['r3', 'r1', 'r2', 'r4', 'r5']);
  /* numbers as numbers; rows that are the same stay in the order of the table */
  both('chance', ['r5', 'r1', 'r2', 'r3', 'r4'], ['r2', 'r3', 'r1', 'r5', 'r4']);
  /* unchecked first: a checkbox without a tick is unchecked, and not without a value */
  both('handled', ['r1', 'r3', 'r5', 'r2', 'r4'], ['r2', 'r4', 'r1', 'r3', 'r5']);
  /* chronological */
  both('seen', ['r2', 'r1', 'r3', 'r4', 'r5'], ['r1', 'r3', 'r2', 'r4', 'r5']);
  both('at', ['r1', 'r4', 'r2', 'r3', 'r5'], ['r2', 'r1', 'r4', 'r3', 'r5']);
  both('when', ['r1', 'r2', 'r3', 'r4', 'r5'], ['r2', 'r1', 'r3', 'r4', 'r5']);
  /* the options' order, and that of the first value where a row has several */
  both('severity', ['r1', 'r5', 'r3', 'r2', 'r4'], ['r2', 'r3', 'r1', 'r5', 'r4']);
  both('tags', ['r4', 'r2', 'r1', 'r3', 'r5'], ['r1', 'r2', 'r4', 'r3', 'r5']);
  /* by the title of the first related row, and by the name of the item */
  both('threatens', ['r1', 'r2', 'r3', 'r4', 'r5'], ['r2', 'r1', 'r3', 'r4', 'r5']);
  both('decided', ['r1', 'r2', 'r3', 'r4', 'r5'], ['r2', 'r1', 'r3', 'r4', 'r5']);
  both('about', ['r3', 'r1', 'r2', 'r4', 'r5'], ['r1', 'r3', 'r2', 'r4', 'r5']);
});

test('a rollup sorts by what it shows: figures and days as such, texts ignoring case, a row it shows nothing for last', () => {
  const doc = risks();
  doc.properties.push({ id: 'rolled', name: 'Rolled', type: 'rollup' });
  const order = (texts: Record<string, string[]>, direction?: 'descending'): string[] =>
    rowsIn(doc, { id: 'v', name: 'V', sorts: [{ property: 'rolled', ...(direction ? { direction } : {}) }] }, '', {
      ...named,
      rolled: (_, row) => texts[row.id] ?? [],
    }).map(row => row.id);
  const numbers = { r1: ['10'], r2: ['9'], r4: ['-1.5'], r5: ['100'] };
  assert.deepEqual(order(numbers), ['r4', 'r2', 'r1', 'r5', 'r3']);
  assert.deepEqual(order(numbers, 'descending'), ['r5', 'r1', 'r2', 'r4', 'r3']);
  assert.deepEqual(order({ r1: ['100%'], r2: ['20%'], r3: ['3%'] }), ['r3', 'r2', 'r1', 'r4', 'r5']);
  assert.deepEqual(order({ r1: ['12 days'], r2: ['1 day'], r3: ['3 days'] }), ['r2', 'r3', 'r1', 'r4', 'r5']);
  assert.deepEqual(order({ r1: ['2026-12-01'], r2: ['2025-12-31'] }), ['r2', 'r1', 'r3', 'r4', 'r5']);
  /* one text among numbers makes them all texts */
  assert.deepEqual(order({ r1: ['beta'], r2: ['Alpha', 'Zeta'], r3: ['10'] }), ['r3', 'r2', 'r1', 'r4', 'r5']);
});

test('the first sort sorts first, and a sort that names a property that is gone is left out', () => {
  assert.deepEqual(sorted({ property: 'handled' }, { property: 'chance', direction: 'descending' }), [
    'r3',
    'r1',
    'r5',
    'r2',
    'r4',
  ]);
  assert.deepEqual(
    sorted({ property: 'chance', direction: 'descending' }, { property: 'name', direction: 'descending' }),
    ['r3', 'r2', 'r1', 'r5', 'r4'],
  );
  assert.deepEqual(sorted({ property: 'gone' }, { property: 'chance' }), ['r5', 'r1', 'r2', 'r3', 'r4']);
  assert.deepEqual(sorted({ property: 'gone' }), EVERY);
});

/* the groups of a view as their keys with the ids of their rows */
const groups = (settings: Partial<TableView>, doc = risks()): Array<[string, string[]]> | undefined => {
  const view: TableView = { id: 'v', name: 'V', ...settings };
  return groupsIn(doc, view, rowsIn(doc, view, '', named), named)
    ?.filter(group => group.shows)
    .map(group => [group.key, group.rows.map(row => row.id)]);
};

test('a view is grouped by a selection, a multiple selection, a checkbox or a relation', () => {
  const doc = risks();
  const can = doc.properties.filter(groupable).map(property => property.id);
  assert.deepEqual(can, ['severity', 'tags', 'handled', 'threatens', 'decided', 'about']);
  /* not grouped: no grouping, one by a property of another type, and one by a property that is gone */
  assert.equal(groups({}), undefined);
  assert.equal(groups({ groupBy: 'chance' }), undefined);
  assert.equal(groups({ groupBy: 'gone' }), undefined);
});

test('each value is a group, plus one for the rows without a value, in their natural order', () => {
  /* the options in their order */
  assert.deepEqual(groups({ groupBy: 'severity' }), [
    ['high', ['r1', 'r5']],
    ['medium', ['r3']],
    ['low', ['r2']],
    ['none', ['r4']],
  ]);
  /* a row with several values is under each */
  assert.deepEqual(groups({ groupBy: 'tags' }), [
    ['billing', ['r1', 'r4']],
    ['grid', ['r2']],
    ['law', ['r1']],
    ['none', ['r3', 'r5']],
  ]);
  /* checked and unchecked, and no group without a value: a checkbox without a tick is unchecked */
  assert.deepEqual(groups({ groupBy: 'handled' }), [
    ['true', ['r2', 'r4']],
    ['false', ['r1', 'r3', 'r5']],
  ]);
  /* the related rows in the order the rows first name them */
  assert.deepEqual(groups({ groupBy: 'threatens' }), [
    ['r2', ['r1']],
    ['r3', ['r1', 'r2']],
    ['none', ['r3', 'r4', 'r5']],
  ]);
  /* a related row that is gone is no group */
  assert.deepEqual(groups({ groupBy: 'decided' }), [
    ['d2', ['r1']],
    ['d1', ['r2']],
    ['none', ['r3', 'r4', 'r5']],
  ]);
  /* the rows of a group are in the order the sorts give */
  assert.deepEqual(groups({ groupBy: 'handled', sorts: [{ property: 'chance', direction: 'descending' }] }), [
    ['true', ['r2', 'r4']],
    ['false', ['r3', 'r1', 'r5']],
  ]);
});

test('what a group is called, and what it is drawn with', () => {
  const doc = risks();
  const of = (groupBy: string): unknown[] =>
    (groupsIn(doc, { id: 'v', name: 'V', groupBy }, doc.rows, named) ?? []).map(group => [
      group.key,
      group.label,
      group.tag,
      group.colour,
    ]);
  assert.deepEqual(of('severity'), [
    ['high', 'High', true, 'red'],
    ['medium', 'Medium', true, 'orange'],
    ['low', 'Low', true, undefined],
    ['none', '', false, undefined],
  ]);
  assert.deepEqual(of('handled'), [
    ['true', 'Checked', false, undefined],
    ['false', 'Unchecked', false, undefined],
  ]);
  assert.deepEqual(of('threatens'), [
    ['r2', 'meters report late', false, undefined],
    ['r3', 'Outage map is stale', false, undefined],
    ['none', '', false, undefined],
  ]);
  assert.deepEqual(of('decided'), [
    ['d2', 'Ask the regulator', false, undefined],
    ['d1', 'Tariff by the day', false, undefined],
    ['none', '', false, undefined],
  ]);
});

test('the order of the groups, the hidden and the folded ones, and hiding the ones without rows', () => {
  const doc = risks();
  /* the keys the view lists first, in its order, and the others after them in their natural order; a key that
     names no group is left out */
  assert.deepEqual(
    groups({ groupBy: 'severity', groupOrder: ['low', 'gone', 'none'] })?.map(([key]) => key),
    ['low', 'none', 'high', 'medium'],
  );
  const view: TableView = {
    id: 'v',
    name: 'V',
    groupBy: 'severity',
    groupOrder: ['none'],
    hiddenGroups: ['medium'],
    collapsed: ['low'],
    filter: [{ property: 'chance', operator: 'is-not-empty' }],
  };
  const every = groupsIn(doc, view, rowsIn(doc, view, '', named), named) ?? [];
  /* every group is listed, so that a hidden one can be shown again; a hidden one does not show, a folded one does */
  assert.deepEqual(
    every.map(group => [group.key, group.hidden, group.shows, group.folded, group.rows.length]),
    [
      ['none', false, true, false, 0],
      ['high', false, true, false, 2],
      ['medium', true, false, false, 1],
      ['low', false, true, true, 1],
    ],
  );
  /* a group without rows does not show where the view hides them */
  assert.deepEqual(
    groups({ ...view, hideEmptyGroups: true })?.map(([key]) => key),
    ['high', 'low'],
  );
  /* a value that names an option that is gone is no value: its row is with the rows without one */
  doc.rows.push({ id: 'r6', cells: [{ property: 'severity', option: 'gone' }] });
  assert.deepEqual(groups({ groupBy: 'severity' }, doc)?.at(-1), ['none', ['r4', 'r6']]);
});

/* a table whose rows are under each other by its parent relation: a over b and c, b over d, and e by itself */
const tree = (): KnowledgeTableDocument => ({
  properties: [
    { id: 'name', name: 'Name', type: 'text', title: true },
    { id: 'under', name: 'Under', type: 'relation', limit: 'one', parent: true },
    { id: 'after', name: 'After', type: 'relation' },
  ],
  views: [],
  rows: [
    {
      id: 'd',
      cells: [
        { property: 'name', text: 'D' },
        { property: 'under', rows: [{ row: 'b' }] },
      ],
    },
    { id: 'a', cells: [{ property: 'name', text: 'A' }] },
    {
      id: 'c',
      cells: [
        { property: 'name', text: 'C' },
        { property: 'under', rows: [{ row: 'a' }] },
      ],
    },
    { id: 'e', cells: [{ property: 'name', text: 'E' }] },
    {
      id: 'b',
      cells: [
        { property: 'name', text: 'B' },
        { property: 'under', rows: [{ row: 'a' }] },
      ],
    },
  ],
});
/* the rows of a view as they nest: "id depth", with + where rows are under it and - where it is folded */
const nested = (settings: Partial<TableView>, search = '', doc = tree()): string[] | undefined => {
  const view: TableView = { id: 'v', name: 'V', ...settings };
  return nestedIn(doc, view, rowsIn(doc, view, search, named))?.map(
    one => `${one.row.id} ${one.depth}${one.folded ? '-' : one.parent ? '+' : ''}`,
  );
};

test('"grouping a view by it nests rows under their parents": to any depth, in the order of the view, each parent with a fold', () => {
  assert.deepEqual(nested({ groupBy: 'under' }), ['a 0+', 'c 1', 'b 1+', 'd 2', 'e 0']);
  /* a view that nests has no groups, and one grouped by another relation, or by none, does not nest */
  const doc = tree();
  const view: TableView = { id: 'v', name: 'V', groupBy: 'under' };
  assert.equal(groupsIn(doc, view, rowsIn(doc, view, '', named), named), undefined);
  assert.equal(nested({ groupBy: 'after' }), undefined);
  assert.equal(nested({}), undefined);
  assert.equal(nested({ groupBy: 'gone' }), undefined);
  /* the order of the view is the order of the rows under one parent */
  assert.deepEqual(nested({ groupBy: 'under', sorts: [{ property: 'name', direction: 'descending' }] }), [
    'e 0',
    'a 0+',
    'c 1',
    'b 1+',
    'd 2',
  ]);
});

test('what is folded is kept with the view (`collapsed`): the rows under a folded parent do not show, to any depth', () => {
  assert.deepEqual(nested({ groupBy: 'under', collapsed: ['b'] }), ['a 0+', 'c 1', 'b 1-', 'e 0']);
  assert.deepEqual(nested({ groupBy: 'under', collapsed: ['a', 'b'] }), ['a 0-', 'e 0']);
  /* a row without rows under it is not folded, whatever the view says */
  assert.deepEqual(nested({ groupBy: 'under', collapsed: ['e', 'gone'] }), ['a 0+', 'c 1', 'b 1+', 'd 2', 'e 0']);
});

test('a row whose parent does not show, is gone, or is under itself in a circle, shows at the top', () => {
  /* the search leaves d and not its parent b */
  assert.deepEqual(nested({ groupBy: 'under' }, 'D'), ['d 0']);
  /* a parent that is gone */
  const lost = tree();
  present(nth(lost.rows, 2).cells, 'lost.rows[2].cells')[1] = { property: 'under', rows: [{ row: 'gone' }] };
  assert.deepEqual(nested({ groupBy: 'under' }, '', lost), ['a 0+', 'b 1+', 'd 2', 'c 0', 'e 0']);
  /* a circle that a file holds: every row shows once, and none is lost */
  const circle = tree();
  present(nth(circle.rows, 1).cells, 'circle.rows[1].cells').push({ property: 'under', rows: [{ row: 'd' }] });
  const shown = nested({ groupBy: 'under' }, '', circle) ?? [];
  assert.deepEqual(shown.map(one => one.split(' ')[0]).sort(), ['a', 'b', 'c', 'd', 'e']);
  assert.equal(shown.includes('e 0'), true);
});

test('the columns of a view: the ones it lists first, without the ones it hides or that name a property that is gone', () => {
  const doc = risks();
  const ids = (view: Partial<TableView>): string[] =>
    columnsIn(doc, { id: 'v', name: 'V', ...view }).map(property => property.id);
  const every = doc.properties.map(property => property.id);
  assert.deepEqual(ids({}), every);
  assert.deepEqual(
    ids({
      columns: [
        { property: 'chance', width: 96 },
        { property: 'gone' },
        { property: 'seen', visible: false },
        { property: 'severity' },
      ],
    }),
    ['chance', 'severity', ...every.filter(id => !['chance', 'seen', 'severity'].includes(id))],
  );
  /* the column that names a row is always there */
  assert.deepEqual(ids({ columns: [{ property: 'name', visible: false }] }), every);
});

/* ---- the calculations (spec 098, FR-025) ---- */

const COUNTS: readonly TableCalculation[] = [
  'count-all',
  'count-values',
  'count-unique',
  'count-empty',
  'count-not-empty',
  'percent-empty',
  'percent-not-empty',
];
const DATES: readonly TableCalculation[] = ['earliest', 'latest', 'date-range'];
const NUMBERS: readonly TableCalculation[] = ['sum', 'average', 'median', 'min', 'max', 'range'];

test('calculations: the counts and the shares are of every type, three more of dates and of dates and times, and six of numbers', () => {
  const of = (type: TablePropertyKind): readonly TableCalculation[] => calculationsOf({ type });
  for (const type of ['text', 'checkbox', 'time', 'selection', 'multipleSelection', 'relation'] as const) {
    assert.deepEqual(of(type), COUNTS, type);
  }
  assert.deepEqual(of('date'), [...COUNTS, ...DATES]);
  assert.deepEqual(of('dateTime'), [...COUNTS, ...DATES]);
  assert.deepEqual(of('number'), [...COUNTS, ...NUMBERS]);
});

/* what the line under a column shows of the five rows of the table */
const under = (property: string, calculation: TableCalculation, doc = risks()): string | undefined => {
  const found = doc.properties.find(one => one.id === property);
  assert.ok(found);
  return calculated(found, doc.rows, calculation);
};

test('calculations: the counts and the shares of the rows in sight, where a row with several values counts each of them', () => {
  /* four of the five rows have a severity, two of them the same one */
  assert.deepEqual(
    COUNTS.map(calculation => under('severity', calculation)),
    ['5', '4', '3', '1', '4', '20%', '80%'],
  );
  /* three rows have tags, four in all, of which one twice */
  assert.deepEqual(
    COUNTS.map(calculation => under('tags', calculation)),
    ['5', '4', '3', '2', '3', '40%', '60%'],
  );
  /* a box that is not ticked is empty */
  assert.deepEqual(
    COUNTS.map(calculation => under('handled', calculation)),
    ['5', '2', '1', '3', '2', '60%', '40%'],
  );
  /* related rows: three in all, of which one twice */
  assert.equal(under('threatens', 'count-values'), '3');
  assert.equal(under('threatens', 'count-unique'), '2');
  assert.equal(under('about', 'count-not-empty'), '2');
  /* of no rows: nothing to count, and no share */
  const none = { ...risks(), rows: [] };
  assert.deepEqual(
    COUNTS.map(calculation => under('severity', calculation, none)),
    ['0', '0', '0', '0', '0', '0%', '0%'],
  );
});

test('calculations: the sum, the average, the median, the least, the most and the range of numbers, to two decimals', () => {
  /* 0, 2, 4 and 4: the median of an even number of them is between the two in the middle */
  assert.deepEqual(
    NUMBERS.map(calculation => under('chance', calculation)),
    ['10', '2.5', '3', '0', '4', '4'],
  );
  const doc = risks();
  nth(doc.rows, 3).cells?.push({ property: 'chance', number: 1.55 });
  /* 0, 1.55, 2, 4 and 4 */
  assert.deepEqual(
    NUMBERS.map(calculation => under('chance', calculation, doc)),
    ['11.55', '2.31', '2', '0', '4', '4'],
  );
  /* of no numbers: nothing */
  const none = { ...risks(), rows: [] };
  assert.deepEqual(
    NUMBERS.map(calculation => under('chance', calculation, none)),
    [undefined, undefined, undefined, undefined, undefined, undefined],
  );
});

test('calculations: the earliest and the latest of dates and of dates and times, as they are written, and the days between them', () => {
  assert.deepEqual(
    DATES.map(calculation => under('seen', calculation)),
    ['2026-01-15', '2026-03-01', '45 days'],
  );
  /* moments are compared as moments, whatever offset they are written with: 09:30 at +02:00 is before 08:00 at Z */
  assert.deepEqual(
    DATES.map(calculation => under('when', calculation)),
    ['2026-10-08T09:30:00+02:00', '2026-10-08T08:00:00Z', '0 days'],
  );
  const doc = risks();
  nth(doc.rows, 2).cells?.push({ property: 'when', dateTime: '2026-10-09T09:00:00Z' });
  assert.equal(under('when', 'date-range', doc), '1 day');
});

test('calculations: "a calculation that does not suit its property\'s type … shows nothing"', () => {
  for (const calculation of NUMBERS) {
    assert.equal(under('severity', calculation), undefined, calculation);
  }
  for (const calculation of DATES) {
    assert.equal(under('chance', calculation), undefined, calculation);
  }
  for (const calculation of [...NUMBERS, ...DATES]) {
    assert.equal(under('at', calculation), undefined, calculation);
  }
  /* as after a change of type, where the values of the old type are still in the rows under their old key */
  const doc = risks();
  nth(doc.properties, 3).type = 'text';
  assert.equal(under('chance', 'sum', doc), undefined);
  assert.equal(under('chance', 'count-not-empty', doc), '0');
});

test('two thousand rows: a sheet of many lines draws those in sight and some beyond them, in steps, and a smaller one is drawn whole (SC-006)', () => {
  assert.equal(drawnOf(Array<number>(DRAWN_WHOLE).fill(33), 0, 660), undefined);
  const talls = Array<number>(2000).fill(33);
  const all = 2000 * 33;
  /* at its start: the twenty lines in sight and forty after them */
  assert.deepEqual(drawnOf(talls, 0, 660), { first: 0, last: 60, before: 0, after: all - 60 * 33 });
  /* scrolled to its thousandth line: forty before the lines in sight and forty after them */
  assert.deepEqual(drawnOf(talls, 1000 * 33, 660), {
    first: 960,
    last: 1060,
    before: 960 * 33,
    after: all - 1060 * 33,
  });
  /* the lines that are drawn are the same ones until the sheet is scrolled a step further */
  assert.deepEqual(drawnOf(talls, 1005 * 33 + 100, 660), drawnOf(talls, 1005 * 33, 660));
  assert.notDeepEqual(drawnOf(talls, 1025 * 33, 660), drawnOf(talls, 1005 * 33, 660));
  /* at its end, and scrolled past it */
  assert.deepEqual(drawnOf(talls, all - 660, 660), { first: 1940, last: 2000, before: 1940 * 33, after: 0 });
  assert.deepEqual(drawnOf(talls, all * 2, 660), { first: 1940, last: 2000, before: 1940 * 33, after: 0 });
  /* lines of other heights, as the headings and the calculations of groups are: what is left empty before and after
     the lines that are drawn is as tall as the lines it stands for, wherever the sheet is scrolled to */
  const mixed = Array.from({ length: 1200 }, (_, at) => (at % 7 ? 33 : 27));
  const whole = mixed.reduce((sum, one) => sum + one, 0);
  for (const top of [0, 5000, 20000, whole - 400]) {
    const part = drawnOf(mixed, top, 400);
    assert.ok(part, String(top));
    const drawn = mixed.slice(part.first, part.last).reduce((sum, one) => sum + one, 0);
    assert.equal(part.before + drawn + part.after, whole, String(top));
    /* and what is in sight is among them */
    assert.ok(part.before <= top && part.before + drawn >= Math.min(whole, top + 400), String(top));
  }
});
