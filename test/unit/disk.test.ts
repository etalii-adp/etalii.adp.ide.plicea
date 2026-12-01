/* The form of a project on disk (project-format.md): the settings files of a folder read and written, and the names a
   folder can hold. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KINDS } from '../../src/storage/backends/common/catalogue/kinds';
import { changesOf, unchanged } from '../../src/storage/disk/differ';
import {
  conflictError,
  disables,
  duplicateIds,
  hasConflictMarkers,
  settingsError,
} from '../../src/storage/disk/errors';
import { kindByEnding, readLevel, type KindOnDisk, type Listed } from '../../src/storage/disk/level';
import { newDiskName, refusedIn, refusedName } from '../../src/storage/disk/names';
import {
  isNote,
  readSettings,
  readUserSettings,
  writeSettings,
  writeUserSettings,
  type NoteLine,
  type Settings,
  type UserSettings,
} from '../../src/storage/disk/settings';
import { newAttributesFile, newIgnoreFile, rootWarnings } from '../../src/storage/disk/root-files';
import { pathOf } from '../../src/storage/rules';

/* the kinds as the catalogue serves them */
const CATALOGUE = KINDS as unknown as KindOnDisk[];

const A = '0c5f1d3e8a9b47d2a6e0f1b2c';
const B = '0b7e2a4c9d1f43e8b5a6c7d8e';
const C = '0a1b2c3d4e5f6a7b8c9d0e1f2';
const N = '0d4e5f6a7b8c9d0e1f2a3b4c5';
const D = '0e5f6a7b8c9d0e1f2a3b4c5d6';

const NOTE_ONE: NoteLine = {
  note: N,
  by: 'A person',
  at: '2026-12-01T20:00:00Z',
  colour: 'yellow',
  box: { x: 40, y: 20, width: 240, height: 120 },
  text: '# A note\n\nWith **two** paragraphs:\n  - and a list',
};
const NOTE_TWO: NoteLine = {
  note: A,
  by: 'B',
  at: '2026-12-01T20:00:00+01:00',
  colour: 'blue',
  box: { x: 0, y: 0, width: 120, height: 72 },
  text: ' starts with a space\n',
};
const full: Settings = {
  header: ['# Shared settings of the level. Committed with the project.'],
  id: C,
  name: 'Data: in & out',
  kind: 'adp/structure-area@0.0.1',
  icon: 'database',
  view: 'files',
  showAllFiles: true,
  accepts: ['adp/data-pipeline', 'adp/analysis-query'],
  children: [
    { id: A, folder: 'meter-readings' },
    { id: B, file: 'outage-report.sql', name: 'Outage report', kind: 'adp/analysis-query@0.0.1' },
    { id: N, file: 'Read me.md', name: 'Read "me"', kind: 'adp/document-markdown@0.0.1', icon: 'book' },
  ],
  canvas: [{ place: A, x: 0, y: 0 }, { place: B, x: 300, y: 12.5 }, { from: A, to: B }, NOTE_ONE, NOTE_TWO],
};
const settingsOf = (text: string): Settings => {
  const read = readSettings(text);
  assert.ok('settings' in read, 'error' in read ? read.error : '');
  return read.settings;
};
const errorOf = (text: string): string => {
  const read = readSettings(text);
  assert.ok('error' in read, 'the file was read');
  return read.error;
};
const NOTE_ONE_LINE = `  - { note: ${N}, by: "A person", at: "2026-12-01T20:00:00Z", colour: yellow, box: { x: 40, y: 20, width: 240, height: 120 }, text: "# A note\\n\\nWith **two** paragraphs:\\n  - and a list" }`;
const NOTE_TWO_LINE = `  - { note: ${A}, by: "B", at: "2026-12-01T20:00:00+01:00", colour: blue, box: { x: 0, y: 0, width: 120, height: 72 }, text: " starts with a space\\n" }`;

test('an .adp is written with its keys in their order, and everything it lists on one line', () => {
  assert.equal(
    writeSettings(full),
    [
      '# Shared settings of the level. Committed with the project.',
      `id: ${C}`,
      'name: "Data: in & out"',
      'kind: adp/structure-area@0.0.1',
      'icon: database',
      'view: files',
      'showAllFiles: true',
      'accepts: [adp/data-pipeline, adp/analysis-query]',
      'children:',
      `  - { id: ${A}, folder: meter-readings }`,
      `  - { id: ${B}, file: outage-report.sql, name: "Outage report", kind: adp/analysis-query@0.0.1 }`,
      `  - { id: ${N}, file: "Read me.md", name: "Read \\"me\\"", kind: adp/document-markdown@0.0.1, icon: book }`,
      'canvas:',
      `  - { place: ${A}, x: 0, y: 0 }`,
      `  - { place: ${B}, x: 300, y: 12.5 }`,
      `  - { from: ${A}, to: ${B} }`,
      NOTE_ONE_LINE,
      NOTE_TWO_LINE,
      '',
    ].join('\n'),
  );
});

test('an .adp that is read is what was written, and written again it is the same text', () => {
  const text = writeSettings(full);
  assert.deepEqual(settingsOf(text), full);
  assert.equal(writeSettings(settingsOf(text)), text);
});

test('a key is written only when it says something', () => {
  const least: Settings = {
    header: [],
    id: A,
    name: 'Group',
    kind: 'adp/structure-group@0.0.1',
    children: [],
    canvas: [],
  };
  assert.equal(writeSettings(least), `id: ${A}\nname: "Group"\nkind: adp/structure-group@0.0.1\n`);
  assert.equal(writeSettings({ ...least, view: 'logical', showAllFiles: false }), writeSettings(least));
  assert.deepEqual(settingsOf(writeSettings(least)), least);
  /* a level that says it takes nothing says so, which is another thing than not saying */
  assert.equal(writeSettings({ ...least, accepts: [] }).split('\n')[3], 'accepts: []');
  assert.deepEqual(settingsOf(writeSettings({ ...least, accepts: [] })).accepts, []);
});

test('adding a child changes one line of an .adp and no other', () => {
  const before = writeSettings(full).split('\n');
  const added = { id: C, file: 'new.sql', name: 'New', kind: 'adp/analysis-query@0.0.1' };
  const after = writeSettings({ ...full, children: [...full.children, added] }).split('\n');
  const fresh = after.filter(line => !before.includes(line));
  assert.deepEqual(fresh, [`  - { id: ${C}, file: new.sql, name: "New", kind: adp/analysis-query@0.0.1 }`]);
  assert.deepEqual(
    after.filter(line => line !== fresh[0]),
    before,
  );
  /* it is the last line of the list */
  assert.equal(after[after.indexOf(fresh[0]) + 1], 'canvas:');
});

test('every line of an .adp is whole by itself: a text with line ends in it is still one line', () => {
  const hard = 'one\ntwo\r\nthree\t"quoted" \\ back' + String.fromCharCode(0x2028, 0x85, 0xfeff) + ' é ✓';
  const one: Settings = { ...full, name: 'A "name"', canvas: [{ ...NOTE_ONE, by: hard, text: hard }] };
  const text = writeSettings(one);
  assert.deepEqual(settingsOf(text), one);
  const breaks = new RegExp(`[\\r${String.fromCharCode(0x2028, 0x85, 0xfeff)}]`);
  assert.ok(!breaks.test(text), 'a character some tools end a line at is written as it is');
  /* a key and then nothing, a key and its value, or one thing of a list between braces */
  for (const line of text.split('\n').slice(1, -1))
    assert.match(line, /^(\w+:( \S.*)?|  - \{ .* \}|  \w+: \S.*)$/, line);
});

test('an id that would read as a number is written between quotes and read back as it is', () => {
  for (const id of [
    '0000000000000000000012e45',
    '0000000000000000000000042',
    '0x00000000000000000000abc',
    '0o00000000000000000000017',
  ]) {
    const one: Settings = {
      ...full,
      id,
      children: [{ id, folder: 'x' }],
      canvas: [
        { place: id, x: 1, y: 2 },
        { from: id, to: id },
        { ...NOTE_ONE, note: id },
      ],
    };
    const text = writeSettings(one);
    assert.ok(text.startsWith(`${full.header[0]}\nid: "${id}"\n`), text);
    assert.deepEqual(settingsOf(text), one);
  }
});

test('what a merge that keeps both sides leaves is read as the form says', () => {
  const text = writeSettings(full);
  const lines = text.split('\n').slice(0, -1);
  const after = (line: string, ...more: string[]): string => {
    const at = lines.indexOf(line);
    assert.ok(at >= 0, line);
    return [...lines.slice(0, at + 1), ...more, ...lines.slice(at + 1), ''].join('\n');
  };
  const child = `  - { id: ${A}, folder: meter-readings }`;
  const place = `  - { place: ${A}, x: 0, y: 0 }`;
  const flow = `  - { from: ${A}, to: ${B} }`;
  /* the same line twice is one, whatever it is */
  for (const line of [child, place, flow, NOTE_ONE_LINE]) assert.deepEqual(settingsOf(after(line, line)), full);
  /* a place given twice is the last one, where the first was */
  assert.deepEqual(settingsOf(after(NOTE_TWO_LINE, `  - { place: ${A}, x: 9, y: 9 }`)).canvas.slice(0, 2), [
    { place: A, x: 9, y: 9 },
    { place: B, x: 300, y: 12.5 },
  ]);
  /* a note given twice with another text is two notes: neither person's words are lost */
  const other = NOTE_TWO_LINE.replace('starts with a space', 'starts otherwise');
  const both = settingsOf(after(NOTE_TWO_LINE, other)).canvas.filter(isNote);
  assert.deepEqual(
    both.map(note => note.text),
    [NOTE_ONE.text, NOTE_TWO.text, ' starts otherwise\n'],
  );
  assert.equal(new Set(both.map(note => note.note)).size, 3);
  assert.match(both[2].note, /^[0-9a-z]{25}$/);
  /* and read again after it was written, they are the same two */
  assert.deepEqual(settingsOf(writeSettings(settingsOf(after(NOTE_TWO_LINE, other)))).canvas.filter(isNote), both);
  /* a list that is there twice is one list, and a line is read by what it holds, under whichever list it stands:
     this is what git leaves when two people each added an element and put it on the canvas */
  const merged = [
    ...lines.slice(0, lines.indexOf('canvas:')),
    `  - { id: ${C}, file: theirs.sql, name: "Theirs", kind: adp/analysis-query@0.0.1 }`,
    ...lines.slice(lines.indexOf('canvas:')),
    `  - { place: ${C}, x: 600, y: 0 }`,
    `  - { id: ${D}, file: ours.sql, name: "Ours", kind: adp/analysis-query@0.0.1 }`,
    ...lines.slice(lines.indexOf('canvas:')),
    `  - { place: ${D}, x: 900, y: 0 }`,
    '',
  ].join('\n');
  const read = settingsOf(merged);
  assert.deepEqual(
    read.children.map(entry => entry.id),
    [A, B, N, C, D],
  );
  assert.deepEqual(read.canvas, [...full.canvas, { place: C, x: 600, y: 0 }, { place: D, x: 900, y: 0 }]);
  /* written again, the file is clean: each list once, each line under its own */
  const clean = writeSettings(read).split('\n');
  assert.equal(clean.filter(line => line === 'canvas:' || line === 'children:').length, 2);
  assert.ok(
    clean.indexOf(`  - { id: ${D}, file: ours.sql, name: "Ours", kind: adp/analysis-query@0.0.1 }`) <
      clean.indexOf('canvas:'),
  );
  assert.deepEqual(settingsOf(clean.join('\n')), read);
});

test('anything else twice is an error, and so is what the form does not know', () => {
  const text = writeSettings(full);
  assert.match(errorOf(text.replace('icon: database', 'icon: database\nicon: cloud')), /"icon" twice/);
  assert.match(errorOf(text.replace('name: "Data: in & out"', 'name: "Data"\nname: "Other"')), /"name" twice/);
  assert.match(errorOf(text + 'colour: red\n'), /"colour", which its form does not know/);
  assert.match(errorOf(text.replace('children:', 'children: {')), /not YAML/);
  assert.match(errorOf(text.replace(`id: ${C}\n`, '')), /id is empty/);
  assert.match(
    errorOf(text.replace('folder: meter-readings', 'folder: meter-readings, file: a.sql')),
    /neither one folder nor one file/,
  );
  assert.match(errorOf(text.replace(', name: "Outage report"', '')), /lacks its name or its kind/);
  assert.match(
    errorOf(text.replace('folder: meter-readings', 'folder: meter-readings, name: "X"')),
    /in the folder's own \.adp/,
  );
  assert.match(errorOf(text.replace('view: files', 'view: tree')), /neither logical nor files/);
  assert.match(errorOf(text.replace('x: 300', 'x: far')), /not a number/);
  assert.match(errorOf(text + '  - { colour: red }\n'), /neither an element nor something on the canvas/);
  assert.match(errorOf(text + '  - just a word\n'), /not a set of keys/);
  assert.match(
    errorOf(text.replace(`from: ${A}, to: ${B}`, `from: ${A}, to: ${B}, by: "X"`)),
    /"by", which its form does not know/,
  );
  /* two different entries of one element: nothing can tell which one is meant */
  assert.match(
    errorOf(text.replace('folder: meter-readings }', `folder: meter-readings }\n  - { id: ${A}, folder: other }`)),
    /is entered twice, as meter-readings and as other/,
  );
});

test('a file with Windows line endings is read, and what is written has none', () => {
  const text = writeSettings(full);
  assert.deepEqual(settingsOf(text.replaceAll('\n', '\r\n')), full);
  assert.ok(!writeSettings(settingsOf(text.replaceAll('\n', '\r\n'))).includes('\r'));
});

test('an .adp written in another style of YAML is read, and written in the one style', () => {
  const loose = [
    '# By hand.',
    `id: ${A}`,
    'name: Group',
    "kind: 'adp/structure-group@0.0.1'",
    'accepts:',
    '  - adp/analysis-query',
    'children:',
    `  - id: ${B}`,
    '    file: a.sql',
    '    name: A',
    '    kind: adp/analysis-query@0.0.1',
    'canvas:',
    `- {place: ${B}, x: 1.0, y: 2}`,
    '',
  ].join('\n');
  assert.equal(
    writeSettings(settingsOf(loose)),
    [
      '# By hand.',
      `id: ${A}`,
      'name: "Group"',
      'kind: adp/structure-group@0.0.1',
      'accepts: [adp/analysis-query]',
      'children:',
      `  - { id: ${B}, file: a.sql, name: "A", kind: adp/analysis-query@0.0.1 }`,
      'canvas:',
      `  - { place: ${B}, x: 1, y: 2 }`,
      '',
    ].join('\n'),
  );
});

test('a .user.adp holds what a person set, and nothing when nothing was set', () => {
  const own: UserSettings = { header: [], view: 'files', showAllFiles: false, canvas: [{ place: A, x: 5, y: 6 }] };
  const text = writeUserSettings(own);
  assert.equal(text, `view: files\nshowAllFiles: false\ncanvas:\n  - { place: ${A}, x: 5, y: 6 }\n`);
  const read = readUserSettings(text);
  assert.ok('settings' in read);
  assert.deepEqual(read.settings, own);
  assert.equal(writeUserSettings({ header: [], canvas: [] }), '');
  const nothing = readUserSettings('');
  assert.ok('settings' in nothing);
  assert.deepEqual(nothing.settings, { header: [], canvas: [] });
  for (const wrong of ['children: []\n', `canvas:\n  - { from: ${A}, to: ${B} }\n`, 'name: "Mine"\n'])
    assert.ok('error' in readUserSettings(wrong), wrong);
});

test('what is read is handed on as a plain value for the schema of its kind', () => {
  const read = readSettings(writeSettings(full));
  assert.ok('settings' in read);
  assert.deepEqual(Object.keys(read.plain), [
    'id',
    'name',
    'kind',
    'icon',
    'view',
    'showAllFiles',
    'accepts',
    'children',
    'canvas',
  ]);
  assert.deepEqual((read.plain.canvas as unknown[]).slice(0, 3), [
    { place: A, x: 0, y: 0 },
    { place: B, x: 300, y: 12.5 },
    { from: A, to: B },
  ]);
});

test('a name a folder cannot hold is refused with the reason', () => {
  for (const name of [
    'a/b',
    'a\\b',
    'a:b',
    'a*b',
    'a?b',
    'a"b',
    'a<b',
    'a>b',
    'a|b',
    'a\u0001b',
    'ends.',
    'ends ',
    'CON',
    'nul.txt',
    'com1',
    'LPT9.md',
    '',
    '.',
    '..',
  ])
    assert.ok(refusedName(name), name);
  for (const name of ['.adp', 'notes.md', 'Read me.md', 'console', 'com10', 'ünïcode.sql', '.gitignore'])
    assert.equal(refusedName(name), undefined, name);
  assert.match(refusedIn('Notes.md', ['notes.md']) ?? '', /only in its capitals/);
  assert.match(refusedIn('notes.md', ['notes.md']) ?? '', /there already/);
  assert.equal(refusedIn('other.md', ['notes.md']), undefined);
});

test('a new element gets a name made from its name, and another when that one is taken', () => {
  assert.equal(newDiskName('Outage report', '.sql', []), 'outage-report.sql');
  assert.equal(newDiskName('Outage report', '.sql', ['Outage-Report.sql']), 'outage-report-2.sql');
  assert.equal(newDiskName('Outage report', '', ['outage-report', 'outage-report-2']), 'outage-report-3');
  assert.equal(newDiskName('CON', '', []), 'con-2');
  assert.equal(newDiskName('???', '.md', []), 'item.md');
});

/* ---- a folder's listing as a level ------------------------------------------------------------------------------ */

const kindNamed = (name: string): KindOnDisk => CATALOGUE.find(kind => kind.name === name)!;
const group = (id: string, name: string, children: Settings['children'] = []): Settings => ({
  header: [],
  id,
  name,
  kind: 'adp/structure-group@0.0.1',
  children,
  canvas: [],
});
const readOf = (settings: Settings) => readSettings(writeSettings(settings));

const level = group(C, 'Data', [
  { id: A, folder: 'meter-readings' },
  { id: B, file: 'outage-report.sql', name: 'Outage report', kind: 'adp/analysis-query@0.0.1', icon: 'chart' },
]);
const listing: Listed[] = [
  { name: '.adp', folder: false },
  { name: '.user.adp', folder: false },
  { name: 'meter-readings', folder: true, own: readOf(group(A, 'Meter readings')) },
  { name: 'outage-report.sql', folder: false },
  { name: 'zeta', folder: true, own: readOf(group(D, 'Zeta')) },
  { name: 'assets', folder: true },
  { name: 'plan.md', folder: false },
  { name: 'ask.prompt.md', folder: false },
  { name: 'picture.png', folder: false },
];

test('a level is what its .adp enters, then the folders and the files nobody entered', () => {
  const read = readLevel('data', level, listing, CATALOGUE);
  assert.deepEqual(read.errors, []);
  assert.deepEqual(
    read.items.map(item => [item.name, item.kind, item.disk, item.folder, item.entered, item.icon]),
    [
      ['Meter readings', 'adp/structure-group@0.0.1', 'meter-readings', true, true, undefined],
      ['Outage report', 'adp/analysis-query@0.0.1', 'outage-report.sql', false, true, 'chart'],
      ['Zeta', 'adp/structure-group@0.0.1', 'zeta', true, true, undefined],
      /* the longest ending decides: a prompt, not a document */
      ['ask', kindNamed('prompt').type, 'ask.prompt.md', false, false, undefined],
      ['plan', kindNamed('doc').type, 'plan.md', false, false, undefined],
    ],
  );
  assert.deepEqual(read.items.map(item => item.id).slice(0, 3), [A, B, D]);
  /* an id that is not kept is made from the path, so it is the same on every read and another elsewhere */
  assert.equal(read.items[4].id, readLevel('data', level, listing, CATALOGUE).items[4].id);
  assert.notEqual(read.items[4].id, readLevel('other', level, listing, CATALOGUE).items[4].id);
  assert.match(read.items[4].id, /^[0-9a-z]{25}$/);
  /* a folder without an .adp, a file of no kind and the folder's own files are beside the elements */
  assert.deepEqual(read.files, ['.adp', '.user.adp', 'picture.png']);
  assert.deepEqual(
    read.carried.map(one => [one.id, one.settings, one.path]),
    [
      [A, 'data/.adp', 'data/meter-readings'],
      [B, 'data/.adp', 'data/outage-report.sql'],
      [D, 'data/zeta/.adp', 'data/zeta'],
    ],
  );
});

test('a file nobody entered is of a kind only when one kind the level takes has its ending', () => {
  const takes = ['adp/ai-prompt', 'adp/analysis-query'];
  const read = readLevel('', level, listing, CATALOGUE, takes);
  assert.deepEqual(
    read.items.filter(item => !item.entered).map(item => item.disk),
    ['ask.prompt.md'],
  );
  assert.ok(read.files.includes('plan.md'));
  assert.equal(kindByEnding('.md', CATALOGUE), undefined);
  assert.equal(kindByEnding('a.unknown', CATALOGUE), undefined);
});

test('an item inside the file of another is named by that file and its own name', () => {
  type T = { name: string; parent?: T; inside?: boolean; files?: string[] };
  const model: T = { name: 'Grid model', files: ['model.did', 'shapes.ttl'] };
  const entity: T = { name: 'Feeder', parent: model, inside: true };
  const form = {
    parentOf: (item: T) => item.parent,
    read: (item: T) => ({
      name: item.name,
      folder: !item.inside,
      kept: { suffix: '', files: item.files ?? [], inside: !!item.inside },
    }),
    root: () => '',
  };
  assert.equal(
    pathOf(entity, {
      ...form,
      parentOf: (item: T) => item.parent ?? (item === model ? ({ name: '' } as T) : undefined),
    }).replace(/^\//, ''),
    'grid-model/model.did#Feeder',
  );
});

test('what is wrong between an .adp and its folder is an error with the files it disables', () => {
  const wrong = group(C, 'Data', [
    { id: A, folder: 'meter-readings' },
    { id: B, file: 'gone.sql', name: 'Gone', kind: 'adp/analysis-query@0.0.1' },
    { id: N, folder: 'broken' },
    { id: D, folder: 'bare' },
    { id: '0f6a7b8c9d0e1f2a3b4c5d6e7', file: 'new.thing', name: 'New', kind: 'adp/not-a-kind@0.0.1' },
    { id: '0g6a7b8c9d0e1f2a3b4c5d6e7', file: 'later.sql', name: 'Later', kind: 'adp/analysis-query@9.0.0' },
  ]);
  const read = readLevel(
    'data',
    wrong,
    [
      { name: 'meter-readings', folder: true, own: readOf(group(D, 'Meter readings')) },
      { name: 'broken', folder: true, own: readSettings('id: [') },
      { name: 'bare', folder: true },
      { name: 'new.thing', folder: false },
      { name: 'later.sql', folder: false },
      { name: 'Later.SQL', folder: false },
      { name: 'aux.md', folder: false },
    ],
    CATALOGUE,
  );
  const by = (code: string) => read.errors.filter(error => error.code === code);
  assert.deepEqual(
    by('gone').map(error => [error.paths, error.itemId]),
    [[['data/.adp'], B]],
  );
  assert.match(by('gone')[0].message, /"Gone" is entered in data\/\.adp and its file, data\/gone\.sql, is not there/);
  assert.deepEqual(
    by('id-mismatch').map(error => error.paths),
    [['data/.adp', 'data/meter-readings/.adp']],
  );
  assert.deepEqual(
    by('unreadable-settings').map(error => error.paths),
    [['data/broken/.adp'], ['data/bare/.adp']],
  );
  assert.deepEqual(
    by('unknown-kind').map(error => [error.paths[0], /No tool|newer/.exec(error.message)?.[0]]),
    [
      ['data/new.thing', 'No tool'],
      ['data/later.sql', 'newer'],
    ],
  );
  assert.deepEqual(
    by('name')
      .map(error => error.paths[0])
      .sort(),
    ['data/aux.md', 'data/later.sql'],
  );
  /* what is wrong stays visible: every entered element whose file or folder is there is an item */
  assert.deepEqual(
    read.items.filter(item => item.entered).map(item => item.disk),
    ['meter-readings', 'broken', 'bare', 'new.thing', 'later.sql'],
  );
  /* and a folder that is right has none */
  assert.deepEqual(readLevel('data', level, listing, CATALOGUE).errors, []);
});

test('an id that two elements carry is one error with both, and the same element twice is none', () => {
  const carried = [
    { id: A, settings: 'data/.adp', path: 'data/a.sql', name: 'A' },
    { id: A, settings: 'portal/.adp', path: 'portal/copy.sql', name: 'Copy' },
    { id: B, settings: 'data/.adp', path: 'data/meter', name: 'Meter' },
    { id: B, settings: 'data/meter/.adp', path: 'data/meter', name: 'Meter' },
  ];
  const errors = duplicateIds(carried);
  assert.equal(errors.length, 1);
  assert.deepEqual(errors[0].paths, ['data/.adp', 'data/a.sql', 'portal/.adp', 'portal/copy.sql']);
  assert.match(errors[0].message, /"A" and "Copy" carry the same id/);
  assert.ok(disables(errors, 'portal/copy.sql'));
  assert.equal(disables(errors, 'data/meter'), undefined);
  assert.deepEqual(duplicateIds(carried.slice(1)), []);
});

test('a settings file that cannot be read, or that its schema refuses, is an error of that file', () => {
  assert.equal(settingsError('data/.adp', readOf(level)), undefined);
  assert.match(
    settingsError('data/.adp', readSettings('id: ['))?.message ?? '',
    /data\/\.adp cannot be read\. It is not YAML/,
  );
  const refuses = (kind: string | undefined) =>
    kind === 'adp/structure-group@0.0.1' ? 'A group takes no solution.' : undefined;
  assert.deepEqual(settingsError('data/.adp', readOf(level), refuses, C), {
    code: 'unreadable-settings',
    message: 'data/.adp cannot be read. A group takes no solution.',
    paths: ['data/.adp'],
    itemId: C,
  });
});

test('the markers git leaves in a file it could not merge are found, and lines that only look like them are not', () => {
  assert.ok(hasConflictMarkers('a\n<<<<<<< HEAD\nours\n=======\ntheirs\n>>>>>>> other\nb\n'));
  assert.ok(hasConflictMarkers('<<<<<<< HEAD\r\nours\r\n=======\r\ntheirs\r\n>>>>>>> other\r\n'));
  assert.ok(!hasConflictMarkers('# Title\n=======\ntext\n'));
  assert.ok(!hasConflictMarkers('<<<<<<< HEAD\nonly the start\n'));
  assert.ok(!hasConflictMarkers('Title\n=======\ntext\n>>>>>>> a quoted line\n'));
  assert.ok(!hasConflictMarkers('>>>>>>> other\n=======\n<<<<<<< HEAD\n'));
  assert.deepEqual(conflictError('data/a.sql', A).paths, ['data/a.sql']);
});

test('two readings of a level differ by what was created, renamed, entered, deleted and moved', () => {
  const before = readLevel('data', level, listing, CATALOGUE);
  assert.ok(unchanged(changesOf(before, readLevel('data', level, listing, CATALOGUE))));
  /* created and deleted on disk */
  const created = readLevel(
    'data',
    level,
    [...listing.filter(one => one.name !== 'plan.md'), { name: 'more.sql', folder: false }],
    CATALOGUE,
  );
  const made = changesOf(before, created);
  assert.deepEqual(
    made.upserted.map(item => item.disk),
    ['more.sql'],
  );
  assert.deepEqual(made.removed, [before.items.find(item => item.disk === 'plan.md')!.id]);
  assert.ok(made.order);
  /* renamed in the IDE: the same id under another name */
  const renamed = group(C, 'Data', [level.children[0], { ...level.children[1], file: 'outages.sql', name: 'Outages' }]);
  const named = changesOf(
    before,
    readLevel(
      'data',
      renamed,
      listing.map(one => (one.name === 'outage-report.sql' ? { ...one, name: 'outages.sql' } : one)),
      CATALOGUE,
    ),
  );
  assert.deepEqual(
    named.upserted.map(item => [item.id, item.name, item.disk]),
    [[B, 'Outages', 'outages.sql']],
  );
  assert.deepEqual(named.removed, []);
  assert.equal(named.order, undefined);
  /* entered: gone under the id made from its path, new under the id it was given */
  const entered = group(C, 'Data', [
    ...level.children,
    { id: N, file: 'plan.md', name: 'Plan', kind: kindNamed('doc').type },
  ]);
  const given = changesOf(before, readLevel('data', entered, listing, CATALOGUE));
  assert.deepEqual(
    given.upserted.map(item => [item.id, item.entered]),
    [[N, true]],
  );
  assert.deepEqual(given.removed, [before.items.find(item => item.disk === 'plan.md')!.id]);
  /* another order, and another file beside the elements */
  const turned = changesOf(
    before,
    readLevel(
      'data',
      group(C, 'Data', [...level.children].reverse()),
      [...listing, { name: 'notes.txt', folder: false }],
      CATALOGUE,
    ),
  );
  assert.deepEqual(turned.upserted, []);
  assert.deepEqual(turned.order?.slice(0, 2), [B, A]);
  assert.deepEqual(turned.files, ['.adp', '.user.adp', 'notes.txt', 'picture.png']);
});

test('a new project ignores what one person set for themselves and merges its settings by keeping both sides', () => {
  assert.equal(newIgnoreFile(), '.user.adp\npreview.cache\n');
  assert.equal(newAttributesFile(), '.adp text eol=lf merge=union\n');
  assert.deepEqual(rootWarnings(newIgnoreFile(), newAttributesFile()), []);
  /* other lines, comments and Windows line endings beside them are nothing to warn of */
  assert.deepEqual(
    rootWarnings(
      '# ours\r\nnode_modules/\r\n.user.adp\r\npreview.cache\r\n',
      '*.png binary\n.adp  merge=union text eol=lf\n',
    ),
    [],
  );
  const none = rootWarnings(undefined, undefined);
  assert.equal(none.length, 2);
  assert.match(none[0], /\.gitignore of the project does not name \.user\.adp and preview\.cache/);
  assert.match(none[1], /\.gitattributes of the project does not give \.adp files text and eol=lf and merge=union/);
  /* a line for other files, or one that is commented out, does not count */
  assert.match(rootWarnings('.user.adp\n# preview.cache\n', newAttributesFile())[0], /does not name preview\.cache:/);
  assert.match(
    rootWarnings(newIgnoreFile(), '*.adp text eol=lf merge=union\n.adp text\n')[0],
    /does not give \.adp files eol=lf and merge=union/,
  );
});
