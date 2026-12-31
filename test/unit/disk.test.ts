/* The form of a project on disk (project-format.md): the settings files of a folder read and written, the names a
   folder can hold, a folder's listing as a level, and a whole project as its files. */
import { nth, present } from '../../src/core/platform/present';
import '../support/with-test-tools';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { kinds as kindsOf } from '../../src/core/service/catalogue/kinds';
import { changesOf, unchanged } from '../../src/core/disk/differ';
import { conflictError, disables, duplicateIds, hasConflictMarkers, settingsError } from '../../src/core/disk/errors';
import { endingOf, kindByEnding, type KindOnDisk, type Listed } from '../../src/core/disk/level';
import { readLevel } from '../../src/core/disk/level-reading';
import { newDiskName, refusedIn, refusedName, wholeName } from '../../src/core/disk/names';
import { readSettings, readUserSettings, writeSettings, writeUserSettings } from '../../src/core/disk/write-settings';
import { isNote, type NoteLine, type Settings, type UserSettings } from '../../src/core/platform/adp-file';
import { newAttributesFile, newIgnoreFile, rootWarnings } from '../../src/core/disk/root-files';
import { plainFiles, readProject, takenBy, writeProject } from '../../src/core/disk/project';
import { readTestNote, writeTestNote } from '../support/tools/test-note/0.0.1/disk/disk';
import { OWN_REPOSITORY, pathOf, wayTo } from '../../src/core/storage/rules/names-and-paths';
import { standIn } from '../support/stand-in';

const KINDS = kindsOf();

/* the kinds as the catalogue serves them */
const CATALOGUE = KINDS as KindOnDisk[];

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
  colour: 'orange',
  view: 'files',
  showAllFiles: true,
  accepts: ['adp/data-pipeline', 'adp/data-query-sql'],
  children: [
    { id: A, folder: 'meter-readings' },
    { id: B, file: 'outage-report.sql', name: 'Outage report', kind: 'adp/data-query-sql@0.0.1' },
    { id: N, file: 'Read me.md', name: 'Read "me"', kind: 'adp/document-markdown@0.0.1', icon: 'book', colour: 'red' },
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
      'colour: orange',
      'view: files',
      'showAllFiles: true',
      'accepts: [adp/data-pipeline, adp/data-query-sql]',
      'children:',
      `  - { id: ${A}, folder: meter-readings }`,
      `  - { id: ${B}, file: outage-report.sql, name: "Outage report", kind: adp/data-query-sql@0.0.1 }`,
      `  - { id: ${N}, file: "Read me.md", name: "Read \\"me\\"", kind: adp/document-markdown@0.0.1, icon: book, colour: red }`,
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

test('an element shown as a note is a note line with of and no text, read and written as the same text', () => {
  const shown = `  - { note: ${C}, of: ${N}, by: "A person", at: "2026-12-16T14:00:00Z", colour: blue, box: { x: 40, y: 220, width: 320, height: 240 } }`;
  const text = writeSettings(full).replace(NOTE_TWO_LINE, NOTE_TWO_LINE + '\n' + shown);
  const read = settingsOf(text);
  const note = present(
    read.canvas.filter(isNote).find(one => one.note === C),
    'the one asked of read.canvas',
  );
  assert.deepEqual([note.of, note.text], [N, '']);
  assert.equal(writeSettings(read), text);
  /* its text is its element's file, never the line's */
  assert.match(errorOf(text.replace(' } }\n', ' }, text: "x" }\n')), /its text is in that element's file/);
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
  const added = { id: C, file: 'new.sql', name: 'New', kind: 'adp/data-query-sql@0.0.1' };
  const after = writeSettings({ ...full, children: [...full.children, added] }).split('\n');
  const fresh = after.filter(line => !before.includes(line));
  assert.deepEqual(fresh, [`  - { id: ${C}, file: new.sql, name: "New", kind: adp/data-query-sql@0.0.1 }`]);
  assert.deepEqual(
    after.filter(line => line !== fresh[0]),
    before,
  );
  /* it is the last line of the list */
  assert.equal(after[after.indexOf(nth(fresh, 0)) + 1], 'canvas:');
});

test('every line of an .adp is whole by itself: a text with line ends in it is still one line', () => {
  const hard = 'one\ntwo\r\nthree\t"quoted" \\ back' + String.fromCharCode(0x2028, 0x85, 0xfeff) + ' é ✓';
  const one: Settings = { ...full, name: 'A "name"', canvas: [{ ...NOTE_ONE, by: hard, text: hard }] };
  const text = writeSettings(one);
  assert.deepEqual(settingsOf(text), one);
  const breaks = new RegExp(`[\\r${String.fromCharCode(0x2028, 0x85, 0xfeff)}]`);
  assert.ok(!breaks.test(text), 'a character some tools end a line at is written as it is');
  /* a key and then nothing, a key and its value, or one thing of a list between braces */
  for (const line of text.split('\n').slice(1, -1)) {
    assert.match(line, /^(\w+:( \S.*)?|  - \{ .* \}|  \w+: \S.*)$/, line);
  }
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
  for (const line of [child, place, flow, NOTE_ONE_LINE]) {
    assert.deepEqual(settingsOf(after(line, line)), full);
  }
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
  assert.match(nth(both, 2).note, /^[0-9a-z]{25}$/);
  /* and read again after it was written, they are the same two */
  assert.deepEqual(settingsOf(writeSettings(settingsOf(after(NOTE_TWO_LINE, other)))).canvas.filter(isNote), both);
  /* a list that is there twice is one list, and a line is read by what it holds, under whichever list it stands:
     this is what git leaves when two people each added an element and put it on the canvas */
  const merged = [
    ...lines.slice(0, lines.indexOf('canvas:')),
    `  - { id: ${C}, file: theirs.sql, name: "Theirs", kind: adp/data-query-sql@0.0.1 }`,
    ...lines.slice(lines.indexOf('canvas:')),
    `  - { place: ${C}, x: 600, y: 0 }`,
    `  - { id: ${D}, file: ours.sql, name: "Ours", kind: adp/data-query-sql@0.0.1 }`,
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
    clean.indexOf(`  - { id: ${D}, file: ours.sql, name: "Ours", kind: adp/data-query-sql@0.0.1 }`) <
      clean.indexOf('canvas:'),
  );
  assert.deepEqual(settingsOf(clean.join('\n')), read);
});

test('anything else twice is an error, and so is what the form does not know', () => {
  const text = writeSettings(full);
  assert.match(errorOf(text.replace('icon: database', 'icon: database\nicon: cloud')), /"icon" twice/);
  assert.match(errorOf(text.replace('name: "Data: in & out"', 'name: "Data"\nname: "Other"')), /"name" twice/);
  assert.match(errorOf(text + 'shape: round\n'), /"shape", which its form does not know/);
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
    '  - adp/data-query-sql',
    'children:',
    `  - id: ${B}`,
    '    file: a.sql',
    '    name: A',
    '    kind: adp/data-query-sql@0.0.1',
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
      'accepts: [adp/data-query-sql]',
      'children:',
      `  - { id: ${B}, file: a.sql, name: "A", kind: adp/data-query-sql@0.0.1 }`,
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
  for (const wrong of ['children: []\n', `canvas:\n  - { from: ${A}, to: ${B} }\n`, 'name: "Mine"\n']) {
    assert.ok('error' in readUserSettings(wrong), wrong);
  }
});

test('the color of an icon is kept beside the icon, is one of the eight an icon is drawn in, and is with the name and the kind of what it is of', () => {
  const text = writeSettings(full);
  const read = settingsOf(text);
  assert.equal(read.colour, 'orange');
  assert.equal(nth(read.children, 2).colour, 'red');
  /* without an icon of its own an element can still have a color of its own, and without a color it has no line */
  const { icon: _icon, ...plain } = full;
  assert.match(writeSettings(plain), /\nkind: adp\/structure-area@0\.0\.1\ncolour: orange\nview: files\n/);
  const { colour: _color, ...grey } = full;
  assert.match(writeSettings(grey), /\nicon: database\nview: files\n/);
  assert.match(
    writeSettings({
      ...full,
      children: [{ id: N, file: 'a.md', name: 'A', kind: 'adp/document-markdown@0.0.1', colour: 'teal' }],
    }),
    /\n {2}- \{ id: \w+, file: a\.md, name: "A", kind: adp\/document-markdown@0\.0\.1, colour: teal \}\n/,
  );
  assert.match(
    errorOf(text.replace('colour: orange', 'colour: pink')),
    /colour is "pink", and is one of blue, green, red, yellow, purple, orange, teal, muted\./,
  );
  assert.match(errorOf(text.replace('colour: red }', 'colour: pink }')), /colour is "pink", and is one of blue, /);
  assert.match(
    errorOf(text.replace('folder: meter-readings }', 'folder: meter-readings, colour: teal }')),
    /is a folder: its name, kind, icon, color and tools are in the folder's own \.adp\./,
  );
  assert.match(
    errorOf(
      text.replace(/\{ id: (\w+), file: outage-report\.sql,[^}]*\}/, '{ id: $1, file: risks.adp, colour: teal }'),
    ),
    /is an \.adp of its own: its color is in that file\./,
  );
});

test("the tools added to an element are kept after its color, a file's in its entry and a folder's in its own .adp, each once, and a name that is no tool is refused", () => {
  const file = { id: N, file: 'a.csproj', name: 'A', kind: 'adp/code-dotnet-project@0.0.1', colour: 'teal' as const };
  const text = writeSettings({
    ...full,
    tools: ['adp/code-dotnet-tests-xunit'],
    children: [{ ...file, tools: ['adp/code-dotnet-tests-xunit'] }],
  });
  assert.match(text, /\ntools: \[adp\/code-dotnet-tests-xunit\]\n/);
  assert.match(
    text,
    /\n {2}- \{ id: \w+, file: a\.csproj, name: "A", kind: adp\/code-dotnet-project@0\.0\.1, colour: teal, tools: \[adp\/code-dotnet-tests-xunit\] \}\n/,
  );
  const read = settingsOf(text);
  assert.deepEqual(read.tools, ['adp/code-dotnet-tests-xunit']);
  assert.deepEqual(nth(read.children, 0).tools, ['adp/code-dotnet-tests-xunit']);
  assert.equal(writeSettings(read), text);
  assert.deepEqual(
    settingsOf(
      text.replace(
        '\ntools: [adp/code-dotnet-tests-xunit]',
        '\ntools: [adp/code-dotnet-tests-xunit, adp/code-dotnet-tests-xunit]',
      ),
    ).tools,
    ['adp/code-dotnet-tests-xunit'],
  );
  assert.match(errorOf(text.replace('\ntools: [adp/code-dotnet-tests-xunit]', '\ntools: [Tests]')), /Tests/);
});

test('what is read is handed on as a plain value for the schema of its kind', () => {
  const read = readSettings(writeSettings(full));
  assert.ok('settings' in read);
  assert.deepEqual(Object.keys(read.plain), [
    'id',
    'name',
    'kind',
    'icon',
    'colour',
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

/* a web page, with everything the three keys of its kind can say */
const page: Settings = {
  header: ['# Shared settings of this folder. Committed with the project.'],
  id: D,
  name: 'Home',
  kind: 'adp/web-page@0.0.1',
  children: [],
  canvas: [],
  from: 'Design system @ develop',
  components: ['Header', 'Card grid', 'Live outage map'],
  sections: [
    { id: 'header', name: 'Header', type: 'nav', binding: 'Static', refresh: 'On load' },
    {
      id: 'map',
      name: 'Live "outage" map',
      type: 'map',
      component: A,
      binding: 'Outages: live',
      refresh: 'Every minute',
    },
    { id: 'usage', name: 'Chart', type: 'chart', unbound: true },
    { id: '12', name: 'Aside' },
  ],
};
const PAGE_LINES = [
  '# Shared settings of this folder. Committed with the project.',
  `id: ${D}`,
  'name: "Home"',
  'kind: adp/web-page@0.0.1',
  'from: "Design system @ develop"',
  'components: ["Header", "Card grid", "Live outage map"]',
  'sections:',
  '  - { id: header, name: "Header", type: nav, binding: "Static", refresh: "On load" }',
  `  - { id: map, name: "Live \\"outage\\" map", type: map, component: ${A}, binding: "Outages: live", refresh: "Every minute" }`,
  '  - { id: usage, name: "Chart", type: chart, unbound: true }',
  '  - { id: "12", name: "Aside" }',
  '',
];

test('the .adp of a web page says where its components come from, which they are, and a line a section, after the keys every folder has', () => {
  const text = writeSettings(page);
  assert.equal(text, PAGE_LINES.join('\n'));
  assert.deepEqual(settingsOf(text), page);
  assert.equal(writeSettings(settingsOf(text)), text);
  /* after what a level lists, where a page has any of it */
  const level = writeSettings({ ...page, children: [{ id: B, folder: 'parts' }], canvas: [{ place: B, x: 1, y: 2 }] });
  assert.deepEqual(
    level
      .split('\n')
      .filter(line => !line.startsWith('  '))
      .slice(4, -1),
    ['children:', 'canvas:', 'from: "Design system @ develop"', PAGE_LINES[5], 'sections:'],
  );
  assert.equal(writeSettings(settingsOf(level)), level);
  /* each of the three is written only when it says something */
  const least = { ...page, from: undefined, components: undefined, sections: undefined };
  assert.equal(writeSettings(least), PAGE_LINES.slice(0, 4).join('\n') + '\n');
  assert.equal(writeSettings({ ...page, from: '', components: [], sections: [] }), writeSettings(least));
  const read = settingsOf(writeSettings(least));
  assert.ok(!('from' in read) && !('components' in read) && !('sections' in read));
  /* a line says what it has to say and no more: a binding that says nothing and an unbound that is not true are left out */
  assert.equal(
    writeSettings({
      ...page,
      sections: [{ id: 'a', name: 'A', type: undefined, binding: '', refresh: '', component: undefined }],
    }).split('\n')[7],
    '  - { id: a, name: "A" }',
  );
  assert.deepEqual(settingsOf(text.replace('unbound: true', 'unbound: false')).sections?.[2], {
    id: 'usage',
    name: 'Chart',
    type: 'chart',
  });
  /* and all of it is handed on for the schema of the kind */
  const whole = readSettings(text);
  assert.ok('settings' in whole);
  assert.deepEqual(Object.keys(whole.plain), ['id', 'name', 'kind', 'from', 'components', 'sections']);
  assert.deepEqual(whole.plain.sections, page.sections);
});

test('a rename and an icon of a web page change their own line and leave the lines of its sections as they are', () => {
  const text = writeSettings(page);
  const renamed = writeSettings({ ...settingsOf(text), name: 'Start' });
  assert.deepEqual(
    renamed.split('\n').filter((line, at) => line !== PAGE_LINES[at]),
    ['name: "Start"'],
  );
  const withIcon = writeSettings({ ...settingsOf(text), icon: 'home' }).split('\n');
  assert.deepEqual(withIcon, [...PAGE_LINES.slice(0, 4), 'icon: home', ...PAGE_LINES.slice(4)]);
});

test('what a merge that keeps both sides leaves of the sections of a web page is read as the form says', () => {
  const text = writeSettings(page);
  const usage = nth(PAGE_LINES, 9);
  /* the list twice is one list, and the same line twice is one line */
  assert.deepEqual(settingsOf(text + 'sections:\n' + usage + '\n'), page);
  assert.deepEqual(settingsOf(text.replace(usage, usage + '\n' + usage)), page);
  assert.deepEqual(settingsOf(text + 'sections:\n  - { id: footer, name: "Footer", type: footer }\n').sections, [
    ...present(page.sections, 'page.sections'),
    { id: 'footer', name: 'Footer', type: 'footer' },
  ]);
  /* two different lines with one id: nothing can tell which one is meant, and both are named by where they are */
  assert.equal(
    errorOf(text + '  - { id: usage, name: "Usage", type: chart, unbound: true }\n'),
    'The section "usage" is there twice, on lines 10 and 12; take one of them out.',
  );
  assert.equal(
    errorOf(text.replace(nth(PAGE_LINES, 7), PAGE_LINES[7] + '\n  - { id: header, name: "Header", type: nav }')),
    'The section "header" is there twice, on lines 8 and 9; take one of them out.',
  );
  /* anything else twice is an error, as for every key */
  assert.match(errorOf(text + 'from: "Elsewhere"\n'), /"from" twice/);
  assert.match(errorOf(text + 'components: ["Footer"]\n'), /"components" twice/);
});

test('a line of a section that says what the form does not know is an error that names the line', () => {
  const text = writeSettings(page);
  assert.match(
    errorOf(text.replace('type: nav, ', 'type: nav, colour: red, ')),
    /^Line 8 has the key "colour", which its form does not know\.$/,
  );
  assert.match(
    errorOf(text.replace('type: nav', 'type: banner')),
    /^Line 8, type is none of nav, hero, cards, map, chart, form, table, footer, title and drop\.$/,
  );
  assert.match(errorOf(text.replace('name: "Header", ', '')), /neither an element nor something on the canvas/);
  assert.match(errorOf(text.replace('unbound: true', 'unbound: yes')), /^Line 10, unbound is not true or false\.$/);
  assert.match(errorOf(text.replace('type: nav', 'type: nav, type: hero')), /^Line 8 has the key "type" twice\.$/);
  assert.match(errorOf(text.replace('from: "Design system @ develop"', 'from: [a]')), /from is not a single value/);
  assert.match(errorOf(text.replace('"Card grid"', '{ a: 1 }')), /components, 2 is not a single value/);
  /* a .user.adp holds nothing of a page */
  assert.ok('error' in readUserSettings('sections:\n' + PAGE_LINES[7] + '\n'));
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
  ]) {
    assert.ok(refusedName(name), name);
  }
  for (const name of ['.adp', 'notes.md', 'Read me.md', 'console', 'com10', 'ünïcode.sql', '.gitignore']) {
    assert.equal(refusedName(name), undefined, name);
  }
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

const kindNamed = (name: string): KindOnDisk =>
  present(
    CATALOGUE.find(kind => kind.name === name),
    'the one asked of CATALOGUE',
  );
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
  {
    id: B,
    file: 'outage-report.sql',
    name: 'Outage report',
    kind: 'adp/data-query-sql@0.0.1',
    icon: 'chart',
    colour: 'red',
  },
]);
const listing: Listed[] = [
  { name: '.adp', folder: false },
  { name: '.user.adp', folder: false },
  { name: 'meter-readings', folder: true, own: readOf({ ...group(A, 'Meter readings'), colour: 'teal' }) },
  { name: 'outage-report.sql', folder: false },
  { name: 'zeta', folder: true, own: readOf(group(D, 'Zeta')) },
  { name: 'assets', folder: true },
  { name: 'plan.md', folder: false },
  { name: 'ask.prompt.md', folder: false },
  { name: 'picture.webp', folder: false },
];

test('a level is what its .adp enters, then the folders and the files nobody entered', () => {
  const read = readLevel('data', level, listing, CATALOGUE);
  assert.deepEqual(read.errors, []);
  assert.deepEqual(
    read.items.map(item => [item.name, item.kind, item.disk, item.folder, item.entered, item.icon, item.colour]),
    [
      ['Meter readings', 'adp/structure-group@0.0.1', 'meter-readings', true, true, undefined, 'teal'],
      ['Outage report', 'adp/data-query-sql@0.0.1', 'outage-report.sql', false, true, 'chart', 'red'],
      ['Zeta', 'adp/structure-group@0.0.1', 'zeta', true, true, undefined, undefined],
      /* the longest ending decides: a prompt, not a document */
      ['ask', kindNamed('ai-prompt').type, 'ask.prompt.md', false, false, undefined, undefined],
      ['plan', kindNamed('document-markdown').type, 'plan.md', false, false, undefined, undefined],
    ],
  );
  assert.deepEqual(read.items.map(item => item.id).slice(0, 3), [A, B, D]);
  /* an id that is not kept is made from the path, so it is the same on every read and another elsewhere */
  assert.equal(nth(read.items, 4).id, nth(readLevel('data', level, listing, CATALOGUE).items, 4).id);
  assert.notEqual(nth(read.items, 4).id, nth(readLevel('other', level, listing, CATALOGUE).items, 4).id);
  assert.match(nth(read.items, 4).id, /^[0-9a-z]{25}$/);
  /* a folder without an .adp, a file of no kind and the folder's own files are beside the elements */
  assert.deepEqual(read.files, ['.adp', '.user.adp', 'picture.webp']);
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
  const takes = ['adp/ai-prompt', 'adp/data-query-sql'];
  const read = readLevel('', level, listing, CATALOGUE, takes);
  assert.deepEqual(
    read.items.filter(item => !item.entered).map(item => item.disk),
    ['ask.prompt.md'],
  );
  assert.ok(read.files.includes('plan.md'));
  assert.equal(kindByEnding('.md', CATALOGUE), undefined);
  assert.equal(kindByEnding('a.unknown', CATALOGUE), undefined);
});

test('a file with another ending of a kind (also) is an item of it, named without that ending (spec 120)', () => {
  const music: KindOnDisk = {
    name: 'music',
    type: 'adp/test-music@0.0.1',
    storedSuffix: '.ly',
    alsoSuffixes: ['.ily'],
    storedFiles: [],
    storedInside: false,
  };
  const read = readLevel(
    '',
    level,
    [
      { name: 'score.ly', folder: false },
      { name: 'parts.ily', folder: false },
      { name: 'notes.txt', folder: false },
    ],
    [music],
    ['adp/test-music'],
  );
  assert.deepEqual(
    read.items.filter(item => !item.entered).map(item => [item.name, item.disk]),
    [
      ['parts', 'parts.ily'],
      ['score', 'score.ly'],
    ],
  );
  assert.ok(read.files.includes('notes.txt'));
  assert.equal(kindByEnding('.ily', [music]), undefined);
  assert.equal(endingOf('a.ily', music), '.ily');
  assert.equal(endingOf('a.ly', music), '.ly');
  assert.equal(endingOf('a.txt', music), '');
});

test('an item inside the file of another is named by that file and its own name', () => {
  interface T {
    name: string;
    parent?: T;
    inside?: boolean;
    files?: string[];
  }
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
      parentOf: (item: T) => item.parent ?? (item === model ? standIn<T>({ name: '' }) : undefined),
    }).replace(/^\//, ''),
    'grid-model/model.did#Feeder',
  );
});

test('what is wrong between an .adp and its folder is an error with the files it disables', () => {
  const wrong = group(C, 'Data', [
    { id: A, folder: 'meter-readings' },
    { id: B, file: 'gone.sql', name: 'Gone', kind: 'adp/data-query-sql@0.0.1' },
    { id: N, folder: 'broken' },
    { id: D, folder: 'bare' },
    { id: '0f6a7b8c9d0e1f2a3b4c5d6e7', file: 'new.thing', name: 'New', kind: 'adp/not-a-kind@0.0.1' },
    { id: '0g6a7b8c9d0e1f2a3b4c5d6e7', file: 'later.sql', name: 'Later', kind: 'adp/data-query-sql@9.0.0' },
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
  assert.match(
    nth(by('gone'), 0).message,
    /"Gone" is entered in data\/\.adp and its file, data\/gone\.sql, is not there/,
  );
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

/* a test note as the text of its own .adp file (test/support/tools/) */
const TABLE = 'adp/test-note@0.0.1';
const tableText = (id: string, name: string, kind = TABLE, icon?: string, colour?: string): string =>
  writeTestNote(
    { header: [], id, name, kind, ...(icon ? { icon } : {}), ...(colour ? { colour } : {}) },
    { objects: [{ id: 'n1', text: 'One' }] },
  );
const tableFile = (name: string, text: string): Listed => ({ name, folder: false, document: readTestNote(text) });

test('a document that is an .adp of its own is entered by its id and its file, and its name, kind and icon are in it', () => {
  const entered = group(C, 'Knowledge', [
    { id: A, file: 'risks.adp' },
    { id: B, folder: 'meter-readings' },
  ]);
  assert.match(writeSettings(entered), /\n {2}- \{ id: 0c5f1d3e8a9b47d2a6e0f1b2c, file: risks\.adp \}\n/);
  assert.deepEqual(settingsOf(writeSettings(entered)).children[0], { id: A, file: 'risks.adp' });
  const read = readLevel(
    'knowledge',
    entered,
    [
      { name: '.adp', folder: false },
      tableFile('risks.adp', tableText(A, 'Risks: open & closed', TABLE, 'shield', 'purple')),
      { name: 'meter-readings', folder: true, own: readOf(group(B, 'Meter readings')) },
      /* nobody entered it, and it reads as a table: an element after the entered ones, by the id it holds */
      tableFile('milestones.adp', tableText(D, 'Milestones')),
      /* an .adp of a kind that is not kept that way is a file beside the elements */
      tableFile('query.adp', tableText(N, 'Query', 'adp/data-query-sql@0.0.1')),
    ],
    CATALOGUE,
  );
  assert.deepEqual(read.errors, []);
  assert.deepEqual(
    read.items.map(item => [
      item.id,
      item.name,
      item.kind,
      item.disk,
      item.folder,
      item.entered,
      item.icon,
      item.adp,
      item.colour,
    ]),
    [
      [A, 'Risks: open & closed', TABLE, 'risks.adp', false, true, 'shield', true, 'purple'],
      [B, 'Meter readings', 'adp/structure-group@0.0.1', 'meter-readings', true, true, undefined, undefined, undefined],
      [D, 'Milestones', TABLE, 'milestones.adp', false, true, undefined, true, undefined],
    ],
  );
  assert.deepEqual(read.files, ['.adp', 'query.adp']);
  assert.deepEqual(
    read.carried.map(one => [one.id, one.settings, one.path]),
    [
      [A, 'knowledge/.adp', 'knowledge/risks.adp'],
      [B, 'knowledge/.adp', 'knowledge/meter-readings'],
      [D, 'knowledge/milestones.adp', 'knowledge/milestones.adp'],
    ],
  );
  /* a level that takes no test note has such a file beside its elements */
  const without = readLevel(
    'knowledge',
    group(C, 'Knowledge'),
    [tableFile('milestones.adp', tableText(D, 'M'))],
    CATALOGUE,
    ['adp/data-query-sql'],
  );
  assert.deepEqual([without.items, without.files, without.errors], [[], ['milestones.adp'], []]);
});

test('an entered .adp of its own that is gone, cannot be read or carries another id is an error of the form', () => {
  const entered = group(C, 'Knowledge', [
    { id: A, file: 'gone.adp' },
    { id: B, file: 'broken.adp' },
    { id: N, file: 'other.adp' },
    { id: D, file: 'query.adp' },
  ]);
  const read = readLevel(
    'knowledge',
    entered,
    [
      { name: 'broken.adp', folder: false, document: readTestNote('id: [') },
      tableFile('other.adp', tableText(A, 'Other')),
      tableFile('query.adp', tableText(D, 'Query', 'adp/data-query-sql@0.0.1')),
      /* one nobody entered that cannot be read is an error and a file beside the elements */
      { name: 'loose.adp', folder: false, document: readTestNote('') },
    ],
    CATALOGUE,
  );
  assert.deepEqual(
    read.errors.map(error => [error.code, error.paths, error.itemId, error.message]),
    [
      [
        'gone',
        ['knowledge/.adp'],
        A,
        '"gone.adp" is entered in knowledge/.adp and its file, knowledge/gone.adp, is not there.',
      ],
      ['unreadable-settings', ['knowledge/broken.adp'], B, nth(read.errors, 1).message],
      [
        'id-mismatch',
        ['knowledge/.adp', 'knowledge/other.adp'],
        N,
        `knowledge/.adp enters knowledge/other.adp with the id ${N}, and knowledge/other.adp gives it ${A}.`,
      ],
      [
        'unreadable-settings',
        ['knowledge/query.adp'],
        D,
        'knowledge/query.adp cannot be read. It names the kind adp/data-query-sql@0.0.1, which is not kept as an .adp of its own.',
      ],
      ['unreadable-settings', ['knowledge/loose.adp'], undefined, 'knowledge/loose.adp cannot be read. It is empty.'],
    ],
  );
  assert.match(nth(read.errors, 1).message, /^knowledge\/broken\.adp cannot be read\. /);
  /* what is wrong stays visible, under the name of its file where its own name cannot be read */
  assert.deepEqual(
    read.items.map(item => [item.id, item.name, item.disk]),
    [
      [B, 'broken.adp', 'broken.adp'],
      [N, 'Other', 'other.adp'],
      [D, 'query.adp', 'query.adp'],
    ],
  );
  assert.deepEqual(read.files, ['loose.adp']);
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
  assert.deepEqual(nth(errors, 0).paths, ['data/.adp', 'data/a.sql', 'portal/.adp', 'portal/copy.sql']);
  assert.match(nth(errors, 0).message, /"A" and "Copy" carry the same id/);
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
  assert.deepEqual(made.removed, [
    present(
      before.items.find(item => item.disk === 'plan.md'),
      'the one asked of before.items',
    ).id,
  ]);
  assert.ok(made.order);
  /* renamed in the IDE: the same id under another name */
  const renamed = group(C, 'Data', [
    nth(level.children, 0),
    { ...nth(level.children, 1), file: 'outages.sql', name: 'Outages' },
  ]);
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
    { id: N, file: 'plan.md', name: 'Plan', kind: kindNamed('document-markdown').type },
  ]);
  const given = changesOf(before, readLevel('data', entered, listing, CATALOGUE));
  assert.deepEqual(
    given.upserted.map(item => [item.id, item.entered]),
    [[N, true]],
  );
  assert.deepEqual(given.removed, [
    present(
      before.items.find(item => item.disk === 'plan.md'),
      'the one asked of before.items',
    ).id,
  ]);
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
  assert.deepEqual(turned.files, ['.adp', '.user.adp', 'notes.txt', 'picture.webp']);
});

test('a new project ignores what one person set for themselves and merges its settings by keeping both sides', () => {
  assert.equal(newIgnoreFile(), '.user.adp\npreview.cache\n');
  assert.equal(newAttributesFile(), '*.adp text eol=lf merge=union\n');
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
  assert.match(nth(none, 0), /\.gitignore of the project does not name \.user\.adp and preview\.cache/);
  assert.match(
    nth(none, 1),
    /\.gitattributes of the project does not give \.adp files text and eol=lf and merge=union/,
  );
  /* a line for other files, or one that is commented out, does not count */
  assert.match(
    nth(rootWarnings('.user.adp\n# preview.cache\n', newAttributesFile()), 0),
    /does not name preview\.cache:/,
  );
  assert.match(
    nth(rootWarnings(newIgnoreFile(), '*.png text eol=lf merge=union\n.adp text\n'), 0),
    /does not give \.adp files eol=lf and merge=union/,
  );
  /* the line a project had before a document could be an .adp of its own is enough until it holds such a document */
  const before = '.adp text eol=lf merge=union\n';
  assert.deepEqual(rootWarnings(newIgnoreFile(), before), []);
  assert.deepEqual(rootWarnings(newIgnoreFile(), newAttributesFile(), true), []);
  const held = rootWarnings(newIgnoreFile(), before, true);
  assert.equal(held.length, 1);
  assert.equal(
    held[0],
    '.gitattributes of the project does not hold the line "*.adp text eol=lf merge=union": two people who add to one document that is a file of its own will get a conflict.',
  );
});

test('git itself gives the line of a new project to the .adp of a folder and to a document that is an .adp of its own', () => {
  const folder = mkdtempSync(join(tmpdir(), 'adp-attributes-'));
  try {
    const git = (...words: string[]): string => execFileSync('git', words, { cwd: folder, encoding: 'utf8' });
    git('init', '-q');
    const asked = (): string[] =>
      git('check-attr', 'merge', 'eol', 'text', '--', '.adp', 'a/.adp', 'a/risks.adp', 'a/notes.md').trim().split('\n');
    writeFileSync(join(folder, '.gitattributes'), newAttributesFile());
    const all = ['.adp', 'a/.adp', 'a/risks.adp'].flatMap(path => [
      `${path}: merge: union`,
      `${path}: eol: lf`,
      `${path}: text: set`,
    ]);
    const none = ['a/notes.md: merge: unspecified', 'a/notes.md: eol: unspecified', 'a/notes.md: text: unspecified'];
    assert.deepEqual(asked(), [...all, ...none]);
    /* the line a project had before reaches the settings of every folder and no document */
    writeFileSync(join(folder, '.gitattributes'), '.adp text eol=lf merge=union\n');
    assert.deepEqual(
      asked().filter(line => line.endsWith('merge: union')),
      ['.adp: merge: union', 'a/.adp: merge: union'],
    );
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

/* ---- a whole project as its files ------------------------------------------------------------------------------- */

const FLOW = '0f6a7b8c9d0e1f2a3b4c5d6e7';
const settingsFor = (id: string, name: string, kind: string, children: Settings['children'] = []): Settings => ({
  header: [],
  id,
  name,
  kind,
  children,
  canvas: [],
});
/* what any folder takes here when neither its .adp nor its kind says */
const TAKEN = ['adp/structure-group', 'adp/data-pipeline', 'adp/data-query-sql', 'adp/document-markdown'];
/* a small project: a group with a query, a file entered as a plain file, a document nobody entered, files that are
   of no kind, a folder that is no element, and a pipeline, which is kept as the files of its folder */
const projectFiles = (): Map<string, string> =>
  new Map([
    ['.adp', writeSettings(settingsFor(C, 'Project', 'adp/structure-solution@0.0.1', [{ id: A, folder: 'data' }]))],
    ['.gitattributes', newAttributesFile()],
    ['.gitignore', newIgnoreFile()],
    [
      'data/.adp',
      writeSettings({
        ...group(A, 'Data', [
          { id: B, file: 'outage-report.sql', name: 'Outage report', kind: 'adp/data-query-sql@0.0.1', icon: 'chart' },
          { id: D, file: 'setup.sql', name: 'setup.sql', kind: 'adp/structure-file@0.0.1' },
          { id: FLOW, folder: 'flow' },
        ]),
        canvas: [{ place: B, x: 10, y: 20 }, { from: B, to: FLOW }, NOTE_ONE],
      }),
    ],
    ['data/.user.adp', writeUserSettings({ header: [], view: 'files', canvas: [{ place: B, x: 1, y: 2 }] })],
    ['data/assets/logo.svg', '<svg/>\n'],
    ['data/assets/print/logo.pdf', 'pdf'],
    ['data/flow/.adp', writeSettings(settingsFor(FLOW, 'Flow', 'adp/data-pipeline@0.0.1'))],
    ['data/flow/extra.sql', 'select 3\n'],
    ['data/flow/pipeline.did', '{}\n'],
    ['data/flow/transform.sql', 'select 2\n'],
    ['data/outage-report.sql', 'select 1\n'],
    ['data/picture.png', 'png'],
    ['data/plan.md', '# Plan\n'],
    ['data/setup.sql', '-- before anything\n'],
  ]);
const sorted = (files: ReadonlyMap<string, string>): Array<[string, string]> =>
  [...files].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

test('a whole project is read from the text of its files: its folders, its files, what is beside them, and what one person set', () => {
  const read = readProject(projectFiles(), CATALOGUE, TAKEN);
  assert.deepEqual(read.errors, []);
  const root = present(read.root, 'read.root');
  assert.deepEqual(
    [root.id, root.name, root.kind, root.disk, root.entered],
    [C, 'Project', 'adp/structure-solution@0.0.1', '', true],
  );
  assert.deepEqual(
    [...present(root.folder, 'root.folder').beside],
    [
      ['.gitattributes', newAttributesFile()],
      ['.gitignore', newIgnoreFile()],
    ],
  );
  const data = nth(present(root.folder, 'root.folder').parts, 0);
  assert.deepEqual(present(root.folder, 'root.folder').parts.length, 1);
  assert.deepEqual(
    present(data.folder, 'data.folder').parts.map(part => [
      part.name,
      part.kind,
      part.disk,
      part.entered,
      part.icon,
      part.text,
      !!part.folder,
    ]),
    [
      ['Outage report', 'adp/data-query-sql@0.0.1', 'outage-report.sql', true, 'chart', 'select 1\n', false],
      /* a file with the ending of a kind the level takes that is entered as a plain file is no query */
      ['setup.sql', 'adp/structure-file@0.0.1', 'setup.sql', true, undefined, '-- before anything\n', false],
      ['Flow', 'adp/data-pipeline@0.0.1', 'flow', true, undefined, undefined, true],
      /* a file nobody entered is of the kind its ending names */
      ['plan', kindNamed('document-markdown').type, 'plan.md', false, undefined, '# Plan\n', false],
    ],
  );
  /* a file of no kind is beside the elements, and so is every file of a folder that is no element, by its path */
  assert.deepEqual(
    [...present(data.folder, 'data.folder').beside],
    [
      ['picture.png', 'png'],
      ['assets/logo.svg', '<svg/>\n'],
      ['assets/print/logo.pdf', 'pdf'],
    ],
  );
  assert.deepEqual(present(data.folder, 'data.folder').user, {
    header: [],
    view: 'files',
    canvas: [{ place: B, x: 1, y: 2 }],
  });
  assert.equal(present(data.folder, 'data.folder').settings.canvas.length, 3);
  /* a kind that is kept as the files of a folder has them for itself, and takes no file it does not name */
  const flow = present(nth(present(data.folder, 'data.folder').parts, 2).folder, 'data.folder.parts[2].folder');
  assert.deepEqual(flow.parts, []);
  assert.deepEqual([...flow.beside.keys()], ['extra.sql', 'pipeline.did', 'transform.sql']);
});

test('a project that was read is written as the same files, byte for byte', () => {
  const files = projectFiles();
  const read = readProject(files, CATALOGUE, TAKEN);
  assert.deepEqual(sorted(writeProject(present(read.root, 'read.root'))), sorted(files));
  /* the children an .adp lists are written from the parts: a part that is taken out is no longer entered, and a file
     nobody entered is written and stays unentered */
  const data = nth(present(present(read.root, 'read.root').folder, 'read.root.folder').parts, 0);
  present(data.folder, 'data.folder').parts = present(data.folder, 'data.folder').parts.filter(
    part => part.disk !== 'setup.sql',
  );
  const written = writeProject(present(read.root, 'read.root'));
  assert.ok(!written.has('data/setup.sql'));
  assert.doesNotMatch(present(written.get('data/.adp'), "written.get('data/.adp')"), /setup\.sql/);
  assert.equal(written.get('data/plan.md'), '# Plan\n');
  assert.doesNotMatch(present(written.get('data/.adp'), "written.get('data/.adp')"), /plan\.md/);
});

test('a project whose files are wrong is read as far as it goes, with what is wrong as errors', () => {
  const none = readProject(new Map([['data/.adp', 'id: x\n']]), CATALOGUE);
  assert.equal(none.root, undefined);
  assert.deepEqual(
    none.errors.map(error => [error.code, error.message, error.paths]),
    [['unreadable-settings', 'The folder has no .adp.', ['.adp']]],
  );
  const broken = readProject(new Map([['.adp', 'id: [\n']]), CATALOGUE);
  assert.equal(broken.root, undefined);
  assert.match(nth(broken.errors, 0).message, /^\.adp cannot be read\. /);

  const files = projectFiles();
  files.set('data/.user.adp', 'view: [\n');
  /* a folder elsewhere carries the id the query has */
  files.set('other/.adp', writeSettings(group(B, 'Other')));
  const read = readProject(files, CATALOGUE, TAKEN);
  assert.ok(read.root, 'a project with errors is still read');
  assert.equal(
    present(nth(present(read.root.folder, 'read.root.folder').parts, 0).folder, 'read.root.folder.parts[0].folder')
      .user,
    undefined,
  );
  const codes = read.errors.map(error => error.code);
  assert.ok(codes.includes('unreadable-settings') && codes.includes('duplicate-id'), codes.join(' '));
  assert.deepEqual(
    present(
      read.errors.find(error => error.code === 'unreadable-settings'),
      'the one asked of read.errors',
    ).paths,
    ['data/.user.adp'],
  );
});

test('a level takes what its .adp says, or what its kind names, or what any folder takes', () => {
  const said = { ...group(A, 'Data'), accepts: ['adp/data-pipeline', 'adp/data-query-sql@0.0.1'] };
  assert.deepEqual(takenBy(said, CATALOGUE, TAKEN), ['adp/data-pipeline', 'adp/data-query-sql']);
  assert.deepEqual(takenBy(settingsFor(A, 'Map', kindNamed('component-typescript').type), CATALOGUE, TAKEN), [
    'adp/structure-group',
    'adp/source-typescript',
  ]);
  /* a kind that is kept as the files of a folder and names nothing takes nothing */
  assert.deepEqual(takenBy(settingsFor(A, 'Flow', 'adp/data-pipeline@0.0.1'), CATALOGUE, TAKEN), []);
  assert.deepEqual(takenBy(group(A, 'Data'), CATALOGUE, TAKEN), TAKEN);
  assert.equal(takenBy(group(A, 'Data'), CATALOGUE), undefined);

  /* the files beside the elements that would read as an element, and are therefore entered as plain files */
  const component = settingsFor(A, 'Map', kindNamed('component-typescript').type);
  assert.deepEqual(
    plainFiles(['README.md', 'setup.ts', 'picture.png', 'vite.config.ts'], component, CATALOGUE, TAKEN),
    ['setup.ts', 'vite.config.ts'],
  );
  assert.deepEqual(plainFiles(['README.md', 'setup.ts'], group(A, 'Data'), CATALOGUE, TAKEN), ['README.md']);
});

test('a kind kept as the files of a folder has those files for itself, and of the rest takes only the kinds it names', () => {
  const files = (...names: string[]): Listed[] => names.map(name => ({ name, folder: false }));
  const unentered = (settings: Settings, listing: Listed[], takes?: string[]): string[] =>
    readLevel('', settings, listing, CATALOGUE, takes).items.map(item => item.disk);
  const pipeline = settingsFor(A, 'Flow', 'adp/data-pipeline@0.0.1');
  const inFlow = files('.adp', 'pipeline.did', 'mapping.yaml', 'transform.sql', 'other.sql');
  assert.deepEqual(unentered(pipeline, inFlow), []);
  /* its own files stay its own whatever the level is said to take */
  assert.deepEqual(unentered(pipeline, inFlow, ['adp/data-query-sql']), ['other.sql']);
  const graph = settingsFor(A, 'Graph', kindNamed('data-knowledge-graph').type);
  const inGraph = files('.adp', 'graph.adp', `a${kindNamed('data-graph-view').storedSuffix}`, 'c.sql', 'd.md');
  assert.deepEqual(unentered(graph, inGraph), [`a${kindNamed('data-graph-view').storedSuffix}`]);
  assert.deepEqual(readLevel('', graph, inGraph, CATALOGUE).files, ['.adp', 'c.sql', 'd.md', 'graph.adp']);
  /* a group takes any kind when nobody says what it takes */
  assert.deepEqual(unentered(group(A, 'Data'), files('.adp', 'c.sql', 'd.md')), ['c.sql', 'd.md']);
});

test('the way from one folder of a repository to another, and where what is linked from the same repository is', () => {
  assert.equal(wayTo('examples/atlas-platform', 'examples/components/outage-map'), '../components/outage-map');
  assert.equal(wayTo('a/b', 'a/b/c'), 'c');
  assert.equal(wayTo('a/b', 'a/b'), '.');
  assert.equal(wayTo('', 'x/y'), 'x/y');
  assert.equal(wayTo('a/b', ''), '../..');
  interface T {
    name: string;
    parent?: T;
    repository?: string;
    root?: string;
  }
  const top: T = { name: 'Atlas' };
  const form = {
    parentOf: (item: T) => item.parent,
    read: (item: T) => ({
      name: item.name,
      folder: true,
      kept: { suffix: '', files: [], inside: false },
      repository: item.repository,
      root: item.root,
    }),
    root: () => '~/git/atlas-platform',
    rootIn: () => 'examples/atlas-platform',
  };
  const own: T = {
    name: 'Outage map',
    parent: top,
    repository: OWN_REPOSITORY,
    root: 'examples/components/outage-map',
  };
  assert.equal(pathOf(own, form), '../components/outage-map');
  /* a folder of the project itself that is linked in is where it is in the project */
  const within: T = { name: 'Part', parent: top, repository: OWN_REPOSITORY, root: 'examples/atlas-platform/parts/a' };
  assert.equal(pathOf(within, form), '~/git/atlas-platform/parts/a');
  assert.equal(pathOf({ name: 'Inside', parent: own }, form), '../components/outage-map/inside');
  /* another repository is a clone beside the project, whatever folder of it is linked */
  const other: T = { name: 'Design', parent: top, repository: 'https://example.org/shared/design.git', root: 'lib' };
  assert.equal(pathOf(other, form), '../shared/design');
  assert.equal(pathOf({ name: 'Plain folder', parent: top }, form), '~/git/atlas-platform/plain-folder');
});

/* spec 101, the folder contract, sections 3 and 8: a user's .adp */
const USER_FILE = [
  `id: ${C}`,
  'name: "Priya Nair"',
  'kind: adp/admin-user@0.0.1',
  'account: { email: "priya.nair@example.org", state: active, created: "2026-11-30T16:05:00Z" }',
  'settings: { theme: dark, animation: false, update: merge }',
  'children:',
  `  - { id: ${A}, folder: default }`,
  '',
].join('\n');

test("a user's .adp keeps the account and the settings one line each, after the kind, and reads back as written", () => {
  const read = readSettings(USER_FILE);
  assert.ok('settings' in read, 'error' in read ? read.error : '');
  assert.deepEqual(read.settings.account, {
    email: 'priya.nair@example.org',
    state: 'active',
    created: '2026-11-30T16:05:00Z',
  });
  assert.deepEqual(read.settings.settings, { theme: 'dark', animation: false, update: 'merge' });
  assert.deepEqual(read.plain.account, read.settings.account);
  assert.deepEqual(read.plain.settings, read.settings.settings);
  assert.equal(writeSettings(read.settings), USER_FILE);
  /* a state that changes is the one line of the account, and no other */
  const locked = writeSettings({
    ...read.settings,
    account: { ...read.settings.account, state: 'locked' },
  });
  const [was, is] = [USER_FILE.split('\n'), locked.split('\n')];
  assert.deepEqual(
    is.filter((line, at) => line !== was[at]),
    ['account: { email: "priya.nair@example.org", state: locked, created: "2026-11-30T16:05:00Z" }'],
  );
  /* with an icon and a color the two stand after them; settings that say nothing are no line */
  const drawn = writeSettings({ ...read.settings, icon: 'user', colour: 'teal', settings: {} });
  assert.deepEqual(drawn.split('\n').slice(2, 6), [
    'kind: adp/admin-user@0.0.1',
    'icon: user',
    'colour: teal',
    'account: { email: "priya.nair@example.org", state: active, created: "2026-11-30T16:05:00Z" }',
  ]);
  assert.ok(!drawn.includes('settings:'));
});

test('an account or the settings twice are one where the lines say the same, and an error that names both where they differ', () => {
  const lines = USER_FILE.split('\n');
  const twice = [...lines.slice(0, 5), lines[3], lines[4], ...lines.slice(5)].join('\n');
  const same = readSettings(twice);
  assert.ok('settings' in same, 'error' in same ? same.error : '');
  assert.equal(writeSettings(same.settings), USER_FILE);
  const other = nth(lines, 3).replace('active', 'locked');
  assert.deepEqual(readSettings([...lines.slice(0, 4), other, ...lines.slice(4)].join('\n')), {
    error: 'The account is there twice and differs, on lines 4 and 5; take one of them out.',
  });
  const dim = [...lines.slice(0, 5), 'settings: { theme: light }', ...lines.slice(5)].join('\n');
  assert.deepEqual(readSettings(dim), {
    error: 'The settings are there twice and differ, on lines 5 and 6; take one of them out.',
  });
});

test('an account that lacks a key, has one too many or a state that is none is said in words', () => {
  const withAccount = (account: string): string => USER_FILE.replace(/^account: .*$/m, `account: ${account}`);
  const said = (account: string): string => {
    const read = readSettings(withAccount(account));
    return 'error' in read ? read.error : '';
  };
  assert.equal(
    said('{ email: "a@example.org", state: active }'),
    'The account of this user is not complete: created is empty.',
  );
  assert.equal(
    said('{ email: "a@example.org", state: gone, created: "2026-11-30T16:05:00Z" }'),
    'gone is no state of an account.',
  );
  assert.equal(
    said('{ email: "a@example.org", state: active, created: "2026-11-30T16:05:00Z", password: "x" }'),
    'account has the key "password", which its form does not know.',
  );
  assert.match(
    (readSettings(USER_FILE.replace('theme: dark', 'theme: { a: 1 }')) as { error: string }).error,
    /settings, theme is not a single value/,
  );
});

test('a kind is kept as a file of one whole name (package.json), or as any file of an ending (.csproj, @a.md)', () => {
  assert.ok(wholeName('package.json'));
  assert.ok(!wholeName('.csproj'));
  assert.ok(!wholeName('@a.md'));
  assert.ok(!wholeName('a/package.json'));
});
