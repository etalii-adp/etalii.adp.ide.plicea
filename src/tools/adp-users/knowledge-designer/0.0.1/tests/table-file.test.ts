/* The file of a knowledge table (project-format.md, section 11; spec 098, contracts/table-file.md): read from its text,
   with what a union merge of git can leave in it and what makes it a file that cannot be read, and written back in
   the one form, so that a change is the lines of what changed and no other. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { KnowledgeTableDocument } from '../document';
import { stampDocument as stampTable } from '../../../../../core/loader/documents';
import { readTable, writeTable } from '../disk/disk';
import type { TableIdentity } from '../disk/table-parts';
import { nth, present } from '../../../../../core/platform/present';

const ID = 'cj8pkwig2c0z648oyjl1ljawa';
const KIND = 'adp/knowledge-designer@0.0.1';
const HEAD = `id: ${ID}\nname: "Risks"\nkind: ${KIND}\n`;

/* the example of the contract: every list, a property of every shape, a view with everything, and a row */
const EXAMPLE =
  HEAD +
  `properties:
  - { id: name, name: "Name", type: text, title: true }
  - { id: severity, name: "Severity", type: selection, options: [{ id: high, name: "High", colour: red }, { id: medium, name: "Medium", colour: orange }, { id: low, name: "Low" }] }
  - { id: chance, name: "Chance in 5", type: number }
  - { id: threatens, name: "Threatens", type: relation, target: 6ya0hsyna514n8p8mr5y4ljwy }
  - { id: handled, name: "Handled", type: checkbox }
  - { id: seen, name: "Seen in", type: relation, target: project, limit: one }
views:
  - { id: all, name: "All risks" }
  - { id: open, name: "Open risks", columns: [{ property: chance, width: 96 }, { property: seen, visible: false }], sorts: [{ property: severity }, { property: chance, direction: descending }], filter: [{ property: handled, operator: is-not-checked }], groupBy: severity }
rows:
  - { id: no-tariff, cells: [{ property: name, text: "The regulator does not approve a tariff by the hour" }, { property: severity, option: high }, { property: chance, number: 2 }, { property: threatens, rows: [{ row: tariff }, { row: default }] }, { property: seen, rows: [{ row: dgzx32t3uemb8gyxi0q513wcg }] }] }
`;

/* what a text reads as; a text that cannot be read fails the test with why */
function read(source: string): { identity: TableIdentity; table: KnowledgeTableDocument } {
  const got = readTable(source);
  if ('error' in got) {
    throw new Error(got.error);
  }
  return got;
}
const errorOf = (source: string): string => {
  const got = readTable(source);
  return 'error' in got ? got.error : '';
};
const again = (source: string): string => {
  const { identity, table } = read(source);
  return writeTable(identity, table);
};
/* a table of one title property and one view, with the lines given after them */
const small = (...more: string[]): string =>
  HEAD +
  ['properties:', '  - { id: name, name: "Name", type: text, title: true }', 'views:', '  - { id: all, name: "All" }']
    .concat(more)
    .join('\n') +
  '\n';

test("a table's file reads as what identifies the table and everything in it, each by the names of the definition", () => {
  const { identity, table } = read(EXAMPLE);
  assert.deepEqual(identity, { header: [], id: ID, name: 'Risks', kind: KIND });
  assert.deepEqual(
    table.properties.map(property => [property.id, property.type]),
    [
      ['name', 'text'],
      ['severity', 'selection'],
      ['chance', 'number'],
      ['threatens', 'relation'],
      ['handled', 'checkbox'],
      ['seen', 'relation'],
    ],
  );
  assert.deepEqual(table.properties[0], { id: 'name', name: 'Name', type: 'text', title: true });
  assert.deepEqual(nth(table.properties, 1).options, [
    { id: 'high', name: 'High', colour: 'red' },
    { id: 'medium', name: 'Medium', colour: 'orange' },
    { id: 'low', name: 'Low' },
  ]);
  assert.equal(nth(table.properties, 3).target, '6ya0hsyna514n8p8mr5y4ljwy');
  assert.deepEqual(table.views, [
    { id: 'all', name: 'All risks' },
    {
      id: 'open',
      name: 'Open risks',
      columns: [
        { property: 'chance', width: 96 },
        { property: 'seen', visible: false },
      ],
      sorts: [{ property: 'severity' }, { property: 'chance', direction: 'descending' }],
      filter: [{ property: 'handled', operator: 'is-not-checked' }],
      groupBy: 'severity',
    },
  ]);
  assert.deepEqual(table.rows, [
    {
      id: 'no-tariff',
      cells: [
        { property: 'name', text: 'The regulator does not approve a tariff by the hour' },
        { property: 'severity', option: 'high' },
        { property: 'chance', number: 2 },
        { property: 'threatens', rows: [{ row: 'tariff' }, { row: 'default' }] },
        { property: 'seen', rows: [{ row: 'dgzx32t3uemb8gyxi0q513wcg' }] },
      ],
    },
  ]);
  assert.equal(table.activeView, undefined);
});

test('a file in the one form that is read and written again is the same text, byte for byte', () => {
  assert.equal(again(EXAMPLE), EXAMPLE);
  /* with everything a table can hold: an icon and its colour, the view it was left in, lines of comment, every type
     and every key */
  const full =
    '# The risks of the strategy.\n# Kept by hand.\n' +
    HEAD +
    `icon: flame
colour: red
activeView: late
properties:
  - { id: name, name: "Name", type: text, title: true }
  - { id: tags, name: "Tags", type: multipleSelection, options: [{ id: a, name: "A", colour: teal }, { id: b, name: "B", colour: gray }] }
  - { id: day, name: "On", type: date }
  - { id: at, name: "At", type: dateTime }
  - { id: from, name: "From", type: time }
  - { id: under, name: "Under", type: relation, limit: one, parent: true }
  - { id: of, name: "Of", type: relation, target: 6ya0hsyna514n8p8mr5y4ljwy, backlinkName: "Risks" }
views:
  - { id: all, name: "All" }
  - { id: late, name: "Late", columns: [{ property: tags, wrap: true, calculate: count-unique }], filterMatch: any, filter: [{ property: day, operator: is-before, date: "2026-12-01" }, { match: all, conditions: [{ property: tags, operator: contains, options: [{ option: a }] }, { match: any, conditions: [{ property: name, operator: is-empty }] }] }], groupBy: tags, hideEmptyGroups: true, freeze: name, groupOrder: [b, a, none], hiddenGroups: ["true"], collapsed: [a] }
rows:
  - { id: one, cells: [{ property: name, text: "A \\"quoted\\" text\\nover two lines" }, { property: tags, options: [{ option: a }, { option: b }] }, { property: day, date: "2026-10-08" }, { property: at, dateTime: "2026-10-08T09:30:00+02:00" }, { property: from, time: "09:30" }, { property: handled, checked: true }] }
  - { id: two }
`;
  assert.equal(again(full), full);
  const { identity, table } = read(full);
  assert.deepEqual(identity.header, ['# The risks of the strategy.', '# Kept by hand.']);
  assert.equal(identity.icon, 'flame');
  assert.equal(identity.colour, 'red');
  assert.match(
    (readTable(full.replace('colour: red', 'colour: pink')) as { error: string }).error,
    /colour is "pink", and is one of blue, green, red, yellow, purple, orange, teal, muted\./,
  );
  assert.equal(table.activeView, 'late');
  assert.equal(nth(table.rows, 0).cells?.[0]?.text, 'A "quoted" text\nover two lines');
  assert.deepEqual(table.rows[1], { id: 'two' });
  /* gray, brown and pink are the definition's, and are kept as written */
  assert.equal(nth(table.properties, 1).options?.[1]?.colour, 'gray');
  assert.equal(nth(table.properties, 6).backlinkName, 'Risks');
});

test('a key that has its default is read as one that is not there, and is not written', () => {
  const wordy = small().replace(
    /properties:[^]*/,
    `activeView: all
properties:
  - { id: name, name: "Name", type: text, title: true, parent: false }
  - { id: kind, name: "Kind", type: selection, title: false, limit: none, options: [{ id: a, name: "A", colour: default }] }
views:
  - { id: all, name: "All", columns: [{ property: kind, visible: true, wrap: false }], sorts: [{ property: kind, direction: ascending }], filterMatch: all, hideEmptyGroups: false, groupOrder: [], filter: [] }
rows:
  - { id: one, cells: [{ property: done, checked: false }, { property: tags, options: [] }] }
`,
  );
  assert.equal(
    again(wordy),
    HEAD +
      `properties:
  - { id: name, name: "Name", type: text, title: true }
  - { id: kind, name: "Kind", type: selection, options: [{ id: a, name: "A" }] }
views:
  - { id: all, name: "All", columns: [{ property: kind }], sorts: [{ property: kind }] }
rows:
  - { id: one }
`,
  );
});

test('a file in another layout of YAML reads as the same table, and is written in the one form', () => {
  const byHand = `# By hand.
id: ${ID}
name: Risks
kind: ${KIND}
properties:
  - id: name
    name: Name
    type: text
    title: true
  - id: chance
    name: 'Chance in 5'
    type: number
views:
  - id: all
    name: All
    groupOrder: [true, false]
rows:
  - id: one
    cells:
      - property: name
        text: 2026
      - { property: chance, number: 2.50 }
`;
  /* a text is a text: a number where a text stands is refused, so that nothing is written that was not read */
  assert.match(errorOf(byHand), /^Line 18, cells, text is not a text\.$/);
  const fixed = byHand.replace('text: 2026', 'text: "2026"');
  assert.equal(
    again(fixed),
    `# By hand.
id: ${ID}
name: "Risks"
kind: ${KIND}
properties:
  - { id: name, name: "Name", type: text, title: true }
  - { id: chance, name: "Chance in 5", type: number }
views:
  - { id: all, name: "All", groupOrder: ["true", "false"] }
rows:
  - { id: one, cells: [{ property: name, text: "2026" }, { property: chance, number: 2.5 }] }
`,
  );
});

test('a value that does not fit its property, and a cell that names what is gone, are kept as written', () => {
  const kept = small(
    'rows:',
    '  - { id: one, cells: [{ property: name, number: 4 }, { property: gone, option: nowhere }, { property: name2, rows: [{ row: gone }] }] }',
  );
  assert.equal(again(kept), kept);
});

test('an id or a key that reads as a number or as true is written between quotes, and read as the text it is', () => {
  const table: KnowledgeTableDocument = {
    properties: [{ id: '1', name: 'Name', type: 'text', title: true }],
    views: [{ id: 'true', name: 'All', hiddenGroups: ['false', 'none', '12'] }],
    rows: [
      {
        id: 'null',
        cells: [
          { property: '1', text: 'x' },
          { property: '0x1f', number: 1e21 },
        ],
      },
    ],
  };
  const text = writeTable({ header: [], id: ID, name: 'A: b, c #d', kind: KIND }, table);
  assert.ok(text.includes('- { id: "1", name: "Name", type: text, title: true }'), text);
  assert.ok(text.includes('- { id: "true", name: "All", hiddenGroups: ["false", none, "12"] }'), text);
  assert.ok(text.includes('{ property: "0x1f", number: 1e+21 }'), text);
  const got = read(text);
  assert.deepEqual(got.table, table);
  assert.equal(got.identity.name, 'A: b, c #d');
});

test('what a union merge of git leaves is read: a list twice, a line under another list, and the same line twice', () => {
  const merged = small(
    'rows:',
    '  - { id: one, cells: [{ property: name, text: "One" }] }',
    'properties:',
    '  - { id: chance, name: "Chance", type: number }',
    '  - { id: two, cells: [{ property: name, text: "Two" }] }',
    '  - { id: late, name: "Late" }',
    'rows:',
    '  - { id: one, cells: [{ property: name, text: "One" }] }',
    '  - { id: three }',
    'views:',
    '  - { id: all, name: "All" }',
  );
  const { table } = read(merged);
  assert.deepEqual(
    table.properties.map(property => property.id),
    ['name', 'chance'],
  );
  assert.deepEqual(
    table.views.map(view => view.id),
    ['all', 'late'],
  );
  assert.deepEqual(
    table.rows.map(row => row.id),
    ['one', 'two', 'three'],
  );
  /* and it is written clean: each list once, each line under its own */
  assert.equal(
    again(merged),
    small(
      '  - { id: late, name: "Late" }',
      'rows:',
      '  - { id: one, cells: [{ property: name, text: "One" }] }',
      '  - { id: two, cells: [{ property: name, text: "Two" }] }',
      '  - { id: three }',
    ).replace('views:', '  - { id: chance, name: "Chance", type: number }\nviews:'),
  );
});

test('two different lines with one id are an error that names both lines, for a property, a view and a row', () => {
  assert.equal(
    errorOf(
      small(
        'rows:',
        '  - { id: one, cells: [{ property: name, text: "One" }] }',
        '  - { id: one, cells: [{ property: name, text: "Uno" }] }',
      ),
    ),
    'The row "one" is there twice, on lines 9 and 10; take one of them out.',
  );
  assert.equal(
    errorOf(small('  - { id: all, name: "Everything" }')),
    'The view "all" is there twice, on lines 7 and 8; take one of them out.',
  );
  assert.equal(
    errorOf(small('properties:', '  - { id: name, name: "Title", type: text, title: true }')),
    'The property "name" is there twice, on lines 5 and 9; take one of them out.',
  );
  /* the same id in two lists is two things */
  assert.equal(errorOf(small('rows:', '  - { id: all }', '  - { id: name }')), '');
});

test('a file that is not a table cannot be read, and says what is wrong with its line', () => {
  const wrong: Array<[source: string, why: RegExp]> = [
    ['', /^It is empty\.$/],
    ['# nothing here\n', /^It is empty\.$/],
    ['id: [\n', /^It is not YAML: .* at line \d+, column \d+/],
    ['- one\n- two\n', /^The file is not a set of keys\.$/],
    [small('shape: round'), /^The file has the key "shape", which its form does not know\.$/],
    [
      small('colour: pink'),
      /^colour is "pink", and is one of blue, green, red, yellow, purple, orange, teal, muted\.$/,
    ],
    [small().replace('id:', 'name: "Twice"\nid:'), /^The file has the key "name" twice\.$/],
    [small().replace(`id: ${ID}\n`, ''), /^id is empty\.$/],
    [small().replace('"Risks"', '12'), /^name is not a text\.$/],
    [small('rows:', '  - one'), /^Line 9 is not a set of keys\.$/],
    [small('rows:', '  - { cells: [] }'), /^Line 9, id is empty\.$/],
    [small('rows: { id: one }'), /^rows is not a list\.$/],
    [small('rows:', '  - { id: one, colour: red }'), /^Line 9 has the key "colour", which its form does not know\.$/],
    [small('rows:', '  - { id: one, cells: [{ property: name }] }'), /^Line 9, cells has a cell without a value\.$/],
    [
      small('rows:', '  - { id: one, cells: [{ property: name, text: "a", number: 1 }] }'),
      /^Line 9, cells holds more than one value: text and number\.$/,
    ],
    [
      small('rows:', '  - { id: one, cells: [{ property: name, number: many }] }'),
      /^Line 9, cells, number is not a number\.$/,
    ],
    [
      small('rows:', '  - { id: one, cells: [{ property: name, rows: [one] }] }'),
      /^Line 9, cells, rows is not a set of keys\.$/,
    ],
    [
      small('properties:', '  - { id: b, name: "B", type: money }'),
      /^Line 9, type is "money", and is one of text, number, checkbox, date, dateTime, time, selection, multipleSelection, relation, rollup\.$/,
    ],
    [small('properties:', '  - { id: b, name: "B", type: text, width: 3 }'), /^Line 9 has the key "width"/],
    [
      small('properties:', '  - { id: b, name: "B", type: selection, options: [{ id: a, name: "A", colour: mauve }] }'),
      /^Line 9, options, colour is "mauve", and is one of default, gray, /,
    ],
    [
      small('  - { id: b, name: "B", columns: [{ property: name, width: 31 }] }'),
      /^Line 8, columns, width is 31, and is a whole number of pixels, at least 32\.$/,
    ],
    [
      small('  - { id: b, name: "B", columns: [{ property: name, width: 40.5 }] }'),
      /^Line 8, columns, width is 40\.5, and is/,
    ],
    [
      small('  - { id: b, name: "B", columns: [{ property: name, calculate: guess }] }'),
      /^Line 8, columns, calculate is "guess"/,
    ],
    [
      small('  - { id: b, name: "B", sorts: [{ property: name, direction: up }] }'),
      /^Line 8, sorts, direction is "up"/,
    ],
    [
      small('  - { id: b, name: "B", filter: [{ property: name, operator: resembles, text: "a" }] }'),
      /^Line 8, filter, operator is "resembles"/,
    ],
    [
      small(
        '  - { id: b, name: "B", filter: [{ match: any, conditions: [{ match: all, conditions: [{ match: any, conditions: [] }] }] }] }',
      ),
      /^Line 8, filter nests its conditions deeper than 3 levels\.$/,
    ],
    [small('  - { id: b, title: "B" }'), /^Line 8 has the key "title", which its form does not know\.$/],
  ];
  for (const [source, why] of wrong) {
    assert.match(errorOf(source), why, source);
  }
  /* three levels are read: the view's own list, a group in it, and a group in that */
  assert.equal(
    errorOf(
      small(
        '  - { id: b, name: "B", filter: [{ match: any, conditions: [{ match: all, conditions: [{ property: name, operator: is-empty }] }] }] }',
      ),
    ),
    '',
  );
});

test('a change is the lines of what changed: a changed entry is its line, an added one a line, a deleted one a line less', () => {
  const { identity, table } = read(EXAMPLE);
  const linesOf = (text: string): string[] => text.split('\n');
  const before = linesOf(EXAMPLE);
  /* a cell of a row */
  const changed = structuredClone(table);
  nth(present(nth(changed.rows, 0).cells, 'changed.rows[0].cells'), 2).number = 3;
  const after = linesOf(writeTable(identity, changed));
  assert.equal(after.length, before.length);
  assert.deepEqual(
    after.flatMap((line, at) => (line === before[at] ? [] : [at])),
    [before.findIndex(line => line.includes('id: no-tariff'))],
  );
  /* a row, a property and a view more */
  const more = structuredClone(table);
  more.rows.push({ id: 'new', cells: [{ property: 'name', text: 'New' }] });
  more.properties.splice(1, 0, { id: 'owner', name: 'Owner', type: 'text' });
  more.views.push({ id: 'mine', name: 'Mine' });
  const added = linesOf(writeTable(identity, more));
  assert.deepEqual(
    added.filter(line => !before.includes(line)),
    [
      '  - { id: owner, name: "Owner", type: text }',
      '  - { id: mine, name: "Mine" }',
      '  - { id: new, cells: [{ property: name, text: "New" }] }',
    ],
  );
  assert.deepEqual(
    before.filter(line => !added.includes(line)),
    [],
  );
  assert.equal(added.indexOf('  - { id: owner, name: "Owner", type: text }'), before.indexOf('properties:') + 2);
  /* the only row less: its line and the key of its list */
  const fewer = structuredClone(table);
  fewer.rows = [];
  const deleted = linesOf(writeTable(identity, fewer));
  assert.deepEqual(
    before.filter(line => !deleted.includes(line)),
    ['rows:', before.find(line => line.includes('id: no-tariff'))],
  );
  /* a rename is the line of the name */
  const renamed = linesOf(writeTable({ ...identity, name: 'Threats' }, table));
  assert.deepEqual(
    renamed.flatMap((line, at) => (line === before[at] ? [] : [line])),
    ['name: "Threats"'],
  );
});

test('a table without a title, a view or a row is written and read: what it lacks is no error of its file', () => {
  const bare = HEAD + 'properties:\nviews:\n';
  assert.deepEqual(read(bare).table, { properties: [], views: [], rows: [] });
  assert.equal(again(bare), bare);
  assert.equal(again(HEAD), bare);
});

test("a table's file is given the id, name, kind, icon and colour the table has now, and nothing else of it changes", () => {
  const stamped = stampTable(EXAMPLE, { id: 'other', name: 'Threats', kind: KIND, icon: 'flame', colour: 'red' });
  assert.equal(stamped, EXAMPLE.replace(HEAD, `id: other\nname: "Threats"\nkind: ${KIND}\nicon: flame\ncolour: red\n`));
  assert.equal(stampTable(stamped, { id: ID, name: 'Risks', kind: KIND }), EXAMPLE);
  /* what cannot be read is left as it is */
  assert.equal(stampTable('id: [\n', { id: ID, name: 'Risks', kind: KIND }), 'id: [\n');
});
