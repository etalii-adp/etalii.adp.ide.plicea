/* A knowledge table in a real workspace (spec 098, phases 1 and 2; spec 096 FR-009, FR-017, FR-024 to FR-026): the table
   is one file `<name>.adp` that says its id, name, kind and icon itself, and its level names that file in one line.
   Adding, renaming, moving and deleting one and giving it an icon write that file and that line and nothing else, each
   taken back by one Undo. It opens with the table tool, which is handed what its file holds; what the tool writes is
   the lines that changed, as one command, on the file as it was read. A file that cannot be read as a table is an
   error in the words of the form: the table is disabled, no command and no tool changes it, it is repaired as text,
   and the error is gone when it reads again. */
import assert from 'node:assert/strict';
import { chmod, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { Storage, type Item, type KnowledgeTableDocument, type Writable } from '../../src/storage';
import { Refused } from '../../src/storage/backend';
import { readTable, writeTable } from '../../src/storage/disk/table';
import { ContentStore } from '../../src/storage/stores/content';
import { STARTERS } from '../../src/tools/adp/tools-starters';
import { adp, cloneOfExample, commit, moments, tempFolder, write } from './on-disk';
import { CODE, page, PASSWORD, program, SILENT } from './program';
import { refused, soon } from './support';

const TABLE = 'adp/knowledge-designer@0.0.1';
const LINE = '*.adp text eol=lf merge=union';
/* a table as its file holds it */
const table0 = (id: string, name: string, icon?: string): string =>
  writeTable(
    { header: [], id, name, kind: TABLE, ...(icon ? { icon } : {}) },
    {
      properties: [
        { id: 'name', name: 'Name', type: 'text', title: true },
        { id: 'done', name: 'Done', type: 'checkbox' },
      ],
      views: [{ id: 'all', name: 'All' }],
      rows: [
        { id: 'r1', cells: [{ property: 'name', text: 'One' }] },
        {
          id: 'r2',
          cells: [
            { property: 'name', text: 'Two' },
            { property: 'done', checked: true },
          ],
        },
      ],
    },
  );
const RISKS = table0('risk0000', 'Risks');
const KNOWLEDGE = adp(
  'know0000',
  'Knowledge',
  'structure-area',
  ['id: risk0000, file: risks.adp', 'id: mile0000, file: milestones.adp'],
  ['accepts: [adp/knowledge-designer, adp/structure-group]'],
  ['place: risk0000, x: 10, y: 20', 'from: risk0000, to: mile0000'],
);
const SIDE = adp('side0000', 'Side', 'structure-group', [], ['accepts: [adp/knowledge-designer]']);
const FILES: Record<string, string> = {
  '.adp': adp('root0000', 'Shop', 'structure-solution', [
    'id: know0000, folder: knowledge',
    'id: side0000, folder: side',
  ]),
  '.gitignore': '.user.adp\npreview.cache\n',
  '.gitattributes': LINE + '\n',
  'knowledge/.adp': KNOWLEDGE,
  'knowledge/risks.adp': RISKS,
  'knowledge/milestones.adp': table0('mile0000', 'Milestones', 'flag'),
  /* a table nobody entered: an element all the same, by the id its file says */
  'knowledge/loose.adp': table0('loos0000', 'Loose ends'),
  'side/.adp': SIDE,
};

async function until(what: string, is: () => boolean | Promise<boolean>): Promise<void> {
  for (let tries = 0; !(await is()); tries++) {
    assert.ok(tries < 600, `${what} did not come about.`);
    await soon();
  }
}
/* a small project of its own, as a repository */
async function shop(files: Record<string, string> = FILES) {
  const folder = join(await tempFolder('table'), 'shop');
  await write(folder, files);
  return on(folder, commit(folder));
}
/* a clone of the example that has the four tables */
async function example() {
  const clone = await cloneOfExample('smart-charging-strategy');
  return on(clone.folder, clone.git);
}
/* a page of somebody who is signed in on a program, with the project of a folder open */
async function on(folder: string, git: (...args: string[]) => string, repository = folder) {
  const { workspace } = await program({ watching: { watcher: SILENT } });
  const storage = new Storage(page(workspace).wire);
  await storage.identity.load();
  await storage.identity.createAccount('Dana Lee', 'dana@example.test', PASSWORD, CODE.text, false);
  await Promise.all([storage.catalogue.load(), storage.projects.load()]);
  const project = await storage.open((await storage.projects.add(folder)).id);
  const item = async (path: string): Promise<Item> => {
    const found = await project.solution.revealPath(path);
    assert.ok(found, path);
    return found;
  };
  /* the table of an item once it is there, as one a test may change */
  const doc = async (of: Item): Promise<Writable<KnowledgeTableDocument>> => {
    await until(`The table of ${of.name}`, () => project.content.doc(of) != null);
    return structuredClone(project.content.doc<KnowledgeTableDocument>(of)) as Writable<KnowledgeTableDocument>;
  };
  /* a second window of the same person on the same project */
  const second = async () => {
    const other = new Storage(page(workspace).wire);
    await other.identity.load();
    await other.identity.signIn(other.identity.workspace, 'dana@example.test', PASSWORD, false);
    await Promise.all([other.catalogue.load(), other.projects.load()]);
    const theirs = await other.open(project.info.id);
    const found = async (path: string): Promise<Item> => {
      const at = await theirs.solution.revealPath(path);
      assert.ok(at, path);
      return at;
    };
    const shown = async (of: Item): Promise<Writable<KnowledgeTableDocument>> => {
      await until(`The table of ${of.name} in the second window`, () => theirs.content.doc(of) != null);
      return structuredClone(theirs.content.doc<KnowledgeTableDocument>(of)) as Writable<KnowledgeTableDocument>;
    };
    return { project: theirs, item: found, doc: shown };
  };
  const onDisk = (path: string): Promise<string> => readFile(join(folder, path), 'utf8');
  const there = (path: string): Promise<boolean> =>
    stat(join(folder, path)).then(
      () => true,
      () => false,
    );
  /* somebody changes a file in a terminal, and the program hears of it */
  const typed = async (path: string, text: string | null): Promise<void> => {
    if (text === null) await rm(join(folder, path));
    else await writeFile(join(folder, path), text);
    await workspace.opened.changed(project.info.id, [path]);
  };
  /* the lines git diff takes away from a file and adds to it */
  const lines = (path: string): string[] =>
    git('diff', '--', path)
      .split('\n')
      .filter(line => /^[-+]/.test(line) && !/^(---|\+\+\+) /.test(line));
  /* what git says changed once everything is staged, so that a rename shows as one */
  const staged = (): string[] => {
    git('add', '--all');
    const found = git('status', '--porcelain').split('\n').filter(Boolean).sort();
    git('reset', '--quiet');
    return found;
  };
  /* the elements of a level as "name | id | icon", in their order; the icon of its kind shows as none */
  const level = async (path: string): Promise<string[]> => {
    const of = await item(path);
    await project.solution.expand(of, level);
    return (of.children ?? []).map(child => `${child.name} | ${child.id} | ${child.icon ?? ''}`);
  };
  const errors = () => project.status.problems.filter(problem => problem.severity === 'error');
  const warnings = () => project.status.problems.filter(problem => problem.severity === 'warning');
  return {
    folder,
    repository,
    git,
    workspace,
    storage,
    project,
    item,
    doc,
    second,
    onDisk,
    there,
    typed,
    lines,
    staged,
    level,
    errors,
    warnings,
  };
}

test('a knowledge table of a clone is an element by what its own file says, entered or not, and it opens with the table tool as what its file holds', async () => {
  const { storage, project, item, doc, level, errors, warnings } = await shop();
  await until('The project to be read', async () => (await level('knowledge')).length === 3);
  assert.deepEqual(await level('knowledge'), [
    'Risks | risk0000 | ',
    'Milestones | mile0000 | flag',
    'Loose ends | loos0000 | ',
  ]);
  const risks = await item('knowledge/risks.adp');
  assert.equal(risks.kind, 'knowledgetable');
  assert.deepEqual([errors(), warnings()], [[], []]);
  /* its tool reads real files: it is handed the table, without the lines that say what the item is */
  assert.equal(storage.catalogue.kind(risks.kind).tool, 'table');
  const read = readTable(RISKS);
  assert.ok('table' in read);
  assert.deepEqual(await doc(risks), read.table);
  assert.deepEqual(Object.keys(await doc(risks)).sort(), ['properties', 'rows', 'views']);
  assert.equal(project.content.text(risks), RISKS);
  /* and so is a table nobody entered */
  assert.deepEqual(await doc(await item('knowledge/loose.adp')), read.table);
});

test('each of the four tables of a clone of the Smart Charging Strategy example opens as the table of its file, and a .knowledge.yaml beside them is text', async () => {
  const { storage, project, item, doc, onDisk, typed, level } = await example();
  for (const name of ['technologies', 'stakeholders', 'milestones', 'risks']) {
    const path = `knowledge/${name}.adp`;
    const table = await item(path);
    assert.equal(storage.catalogue.kind(table.kind).tool, 'table', name);
    const read = readTable(await onDisk(path));
    assert.ok('table' in read, name);
    const shown = await doc(table);
    assert.deepEqual(shown, read.table, name);
    assert.ok(shown.properties.length > 1 && shown.views.length > 0 && (shown.rows?.length ?? 0) > 1, name);
  }
  /* the file of a table as it was kept before is no table: it is a file beside the elements, and text */
  const before = await level('knowledge');
  await typed('knowledge/notes.knowledge.yaml', 'properties: []\n');
  const knowledge = await item('knowledge');
  await until(
    'The text of the file beside the tables',
    () => project.content.file(knowledge, 'notes.knowledge.yaml')?.text === 'properties: []\n',
  );
  assert.deepEqual(await level('knowledge'), before);
});

test('what the table tool writes is the lines that changed in the file of the table, a command each, and a program that is started again reads it', async () => {
  const { folder, git, project, item, doc, onDisk, lines } = await shop();
  const PATH = 'knowledge/risks.adp';
  const risks = await item(PATH);
  const table = await doc(risks);
  /* a cell that is changed is the line of its row */
  table.rows![0]!.cells![0] = { property: 'name', text: 'First' };
  await project.content.write(risks, structuredClone(table));
  const cell = [
    '-  - { id: r1, cells: [{ property: name, text: "One" }] }',
    '+  - { id: r1, cells: [{ property: name, text: "First" }] }',
  ];
  assert.deepEqual(lines(PATH), cell);
  /* the file holds it when the write is answered, and what was written is what is held */
  assert.deepEqual(project.content.doc(risks), table);
  assert.equal(project.content.text(risks), await onDisk(PATH));
  /* a row that is added is one line, after the rows that are there */
  table.rows!.push({ id: 'r3', cells: [{ property: 'name', text: 'Three' }] });
  await project.content.write(risks, structuredClone(table));
  const row = '+  - { id: r3, cells: [{ property: name, text: "Three" }] }';
  assert.deepEqual(lines(PATH).sort(), [...cell, row].sort());
  /* a property that is renamed and a view that is added are a line each */
  table.properties[1]!.name = 'Handled';
  table.views.push({ id: 'open', name: 'Open' });
  await project.content.write(risks, structuredClone(table));
  assert.deepEqual(
    lines(PATH).sort(),
    [
      ...cell,
      row,
      '-  - { id: done, name: "Done", type: checkbox }',
      '+  - { id: done, name: "Handled", type: checkbox }',
      '+  - { id: open, name: "Open" }',
    ].sort(),
  );
  /* the lines that say what the item is are as they were, and no other file is touched */
  assert.ok((await onDisk(PATH)).startsWith(`id: risk0000\nname: "Risks"\nkind: ${TABLE}\nproperties:\n`));
  assert.equal(git('status', '--porcelain'), ' M knowledge/risks.adp\n');
  /* a table that did not change is not written, and is no command */
  const before = await moments(folder);
  await project.content.write(risks, structuredClone(table));
  assert.deepEqual(await moments(folder), before);
  /* a program that is started on the folder reads what was written */
  const again = await on(folder, git);
  assert.deepEqual(await again.doc(await again.item(PATH)), table);
  /* each write was one command: three steps of Undo, and the clone is as it was */
  for (let times = 0; times < 3; times++) await project.history.undo();
  assert.equal(git('status', '--porcelain'), '');
  assert.equal(await onDisk(PATH), RISKS);
  await until('The table as it was', () => project.content.doc<KnowledgeTableDocument>(risks)?.rows?.length === 2);
});

test('a table of two thousand rows is read, a cell of it is changed and it is written, and one line of its file differs (SC-006)', async t => {
  const ROWS = 2000;
  const PATH = 'knowledge/large.adp';
  const LARGE = writeTable(
    { header: [], id: 'larg0000', name: 'Large', kind: TABLE },
    {
      properties: [
        { id: 'name', name: 'Name', type: 'text', title: true },
        { id: 'done', name: 'Done', type: 'checkbox' },
      ],
      views: [{ id: 'all', name: 'All' }],
      rows: Array.from({ length: ROWS }, (_, at) => ({
        id: `r${at + 1}`,
        cells: [
          { property: 'name', text: `Row ${at + 1}` },
          ...(at % 2 ? [{ property: 'done', checked: true as const }] : []),
        ],
      })),
    },
  );
  const { project, item, doc, lines, onDisk, git } = await shop({ ...FILES, [PATH]: LARGE });
  let started = Date.now();
  const large = await item(PATH);
  const table = await doc(large);
  const read = Date.now() - started;
  assert.equal(table.rows?.length, ROWS);
  /* a cell of a row far down is changed: the file is written whole, and differs in the line of that row */
  table.rows![1499]!.cells![0] = { property: 'name', text: 'Changed' };
  started = Date.now();
  await project.content.write(large, structuredClone(table));
  const wrote = Date.now() - started;
  const was = LARGE.split('\n').find(line => line.includes('id: r1500,'));
  assert.ok(was);
  assert.deepEqual(lines(PATH), [`-${was}`, `+${was.replace('"Row 1500"', '"Changed"')}`]);
  assert.equal(await onDisk(PATH), LARGE.replace('"Row 1500"', '"Changed"'));
  assert.equal(git('status', '--porcelain'), ` M ${PATH}\n`);
  /* and a row that is added at its end is one line more */
  table.rows!.push({ id: 'r2001', cells: [{ property: 'name', text: 'One more' }] });
  await project.content.write(large, structuredClone(table));
  assert.equal(lines(PATH).length, 3);
  t.diagnostic(`a table of ${ROWS} rows was read in ${read} ms, and written with one cell changed in ${wrote} ms`);
});

test('a table that changed on disk shows the change, a write on the table as it was before is refused with the reason and read again, and two windows see what the other changed', async () => {
  const { folder, project, item, doc, onDisk, typed, second } = await shop();
  const PATH = 'knowledge/risks.adp';
  const risks = await item(PATH);
  const table = await doc(risks);
  const rows = (): number | undefined => project.content.doc<KnowledgeTableDocument>(risks)?.rows?.length;
  /* a line that somebody adds in a terminal shows in the table that is open */
  const three = RISKS + '  - { id: r3, cells: [{ property: name, text: "Three" }] }\n';
  await typed(PATH, three);
  await until('The row that was added in a terminal', () => rows() === 3);
  /* a file that changed without the program hearing of it yet: what the tool writes was made on the table as it was
     before, so it is refused, nothing is written, and the table is read again */
  const four = three + '  - { id: r4, cells: [{ property: name, text: "Four" }] }\n';
  await writeFile(join(folder, PATH), four);
  table.rows![0]!.cells![0] = { property: 'name', text: 'First' };
  const no = await refused(project.content.write(risks, structuredClone(table)));
  assert.deepEqual(
    [no.code, no.message],
    ['conflict', `${PATH} changed on disk since it was opened here. Nothing was written.`],
  );
  assert.equal(await onDisk(PATH), four);
  await until('The table as the file has it now', () => rows() === 4);
  /* a second window on the same table: each sees what the other writes */
  const other = await second();
  const theirs = await other.item(PATH);
  const seen = await other.doc(theirs);
  assert.equal(seen.rows?.length, 4);
  seen.rows!.push({ id: 'r5', cells: [{ property: 'name', text: 'Five' }] });
  await other.project.content.write(theirs, structuredClone(seen));
  await until('The row of the second window', () => rows() === 5);
  const mine = await doc(risks);
  mine.rows = mine.rows!.filter(row => row.id !== 'r1');
  await project.content.write(risks, structuredClone(mine));
  await until(
    'The row that the first window took out',
    () => other.project.content.doc<KnowledgeTableDocument>(theirs)?.rows?.length === 4,
  );
  assert.deepEqual(
    (await other.doc(theirs)).rows!.map(row => row.id),
    ['r2', 'r3', 'r4', 'r5'],
  );
});

test('two tables written as one are a line each in their own file and one command, which one Undo takes back in both; where one of them changed on disk neither is written (FR-027, FR-030)', async () => {
  const { folder, git, project, item, doc, onDisk, lines, second } = await shop();
  const [RISK, MILE] = ['knowledge/risks.adp', 'knowledge/milestones.adp'];
  const [risks, milestones] = [await item(RISK), await item(MILE)];
  const rowsOf = (of: Item): string[] | undefined =>
    project.content.doc<KnowledgeTableDocument>(of)?.rows?.map(row => row.id);
  /* a row is made in the one table and a cell of the other names it, as a row made from a relation cell is */
  const [risk, mile] = [await doc(risks), await doc(milestones)];
  mile.rows!.push({ id: 'r9', cells: [{ property: 'name', text: 'Launch' }] });
  risk.rows![0]!.cells![0] = { property: 'name', text: 'One, before Launch' };
  const other = await second();
  const theirs = [await other.item(RISK), await other.item(MILE)];
  await Promise.all(theirs.map(one => other.doc(one)));
  await project.content.writeSeveral(
    [
      { item: milestones, doc: structuredClone(mile) },
      { item: risks, doc: structuredClone(risk) },
    ],
    'Add Launch to Milestones',
  );
  assert.deepEqual(lines(MILE), ['+  - { id: r9, cells: [{ property: name, text: "Launch" }] }']);
  assert.deepEqual(lines(RISK), [
    '-  - { id: r1, cells: [{ property: name, text: "One" }] }',
    '+  - { id: r1, cells: [{ property: name, text: "One, before Launch" }] }',
  ]);
  assert.equal(git('status', '--porcelain'), ` M ${MILE}\n M ${RISK}\n`);
  /* what was written is what is held when the write is answered, of both, and another window is shown both */
  assert.deepEqual([project.content.doc(milestones), project.content.doc(risks)], [mile, risk]);
  assert.deepEqual(
    [project.content.text(milestones), project.content.text(risks)],
    [await onDisk(MILE), await onDisk(RISK)],
  );
  await until(
    'The two tables in the second window',
    () =>
      other.project.content.doc<KnowledgeTableDocument>(theirs[1])?.rows?.length === 3 &&
      other.project.content.doc<KnowledgeTableDocument>(theirs[0])?.rows?.[0]?.cells?.[0]?.text ===
        'One, before Launch',
  );
  /* it is one command in the words it was given, and one Undo leaves the clone as it was */
  assert.equal(project.history.undoLabel, 'Add Launch to Milestones');
  await project.history.undo();
  assert.equal(git('status', '--porcelain'), '');
  assert.equal(project.history.undoLabel, '');
  await until('Both tables as they were', () => rowsOf(milestones)?.length === 2 && !!rowsOf(risks));
  await until(
    'The first table as it was',
    () => project.content.doc<KnowledgeTableDocument>(risks)?.rows?.[0]?.cells?.[0]?.text === 'One',
  );
  /* Redo writes both again */
  await project.history.redo();
  assert.equal(git('status', '--porcelain'), ` M ${MILE}\n M ${RISK}\n`);
  await project.history.undo();
  await until('Both tables as they were, once more', () => rowsOf(milestones)?.length === 2);
  await until(
    'The first table as it was, once more',
    () => project.content.doc<KnowledgeTableDocument>(risks)?.rows?.[0]?.cells?.[0]?.text === 'One',
  );
  /* a file that changed without the program hearing of it: the whole is refused with the reason, neither file is
     written, nothing is added to the history, and the table that changed is read again */
  const more = (await onDisk(MILE)) + '  - { id: r7, cells: [{ property: name, text: "Pilot" }] }\n';
  await writeFile(join(folder, MILE), more);
  const before = await moments(folder);
  const no = await refused(
    project.content.writeSeveral([
      { item: risks, doc: structuredClone(risk) },
      { item: milestones, doc: structuredClone(mile) },
    ]),
  );
  assert.deepEqual(
    [no.code, no.message],
    ['conflict', `${MILE} changed on disk since it was opened here. Nothing was written.`],
  );
  assert.deepEqual(await moments(folder), before);
  assert.equal(await onDisk(RISK), RISKS);
  assert.equal(project.history.undoLabel, '');
  await until('The table as its file has it now', () => rowsOf(milestones)?.includes('r7') === true);
  assert.deepEqual(rowsOf(risks), ['r1', 'r2']);
  /* two tables that did not change are not written, and are no command */
  await project.content.writeSeveral([
    { item: risks, doc: await doc(risks) },
    { item: milestones, doc: await doc(milestones) },
  ]);
  assert.deepEqual(await moments(folder), before);
  assert.equal(project.history.undoLabel, '');
});

test('a table whose file is read-only on disk, and a table that a link brought, are read, and what their tool writes is refused with the reason', async () => {
  const { folder, git, project, item, doc, onDisk } = await shop();
  const PATH = 'knowledge/milestones.adp';
  /* the file is read-only before the table is opened, so a program that has read it hears nothing of it */
  await chmod(join(folder, PATH), 0o444);
  const milestones = await item(PATH);
  const table = await doc(milestones);
  assert.equal(table.rows?.length, 2);
  assert.equal(project.content.held(milestones)?.readOnly, true);
  assert.deepEqual(
    project.status.problems.filter(problem => problem.paths.includes(PATH)),
    [],
  );
  table.rows!.pop();
  const no = await refused(project.content.write(milestones, structuredClone(table)));
  assert.deepEqual([no.code, no.message], ['read-only', `${PATH} is read-only on disk. Nothing was written.`]);
  assert.equal(await onDisk(PATH), table0('mile0000', 'Milestones', 'flag'));
  assert.equal(git('status', '--porcelain'), '');

  /* a table under a link: a project in a folder of a repository, with a link to another folder of it */
  const root = await tempFolder('table-link');
  await write(root, {
    ...Object.fromEntries(Object.entries(FILES).map(([path, text]) => ['shop/' + path, text])),
    'shop/.adp': adp('root0000', 'Shop', 'structure-solution', [
      'id: know0000, folder: knowledge',
      'id: side0000, folder: side',
      'id: lpar0000, folder: shared',
    ]),
    'shop/shared/.adp': adp(
      'lpar0000',
      'Shared',
      'structure-link',
      [],
      ['link:', '  repository: "."', '  root: parts'],
    ),
    'parts/.adp': adp(
      'part0000',
      'Parts',
      'structure-area',
      ['id: glos0000, file: glossary.adp'],
      ['accepts: [adp/knowledge-designer]'],
    ),
    'parts/glossary.adp': table0('glos0000', 'Glossary'),
  });
  const linked = await on(join(root, 'shop'), commit(root), root);
  const glossary = await linked.item('shared/glossary.adp');
  const brought = await linked.doc(glossary);
  assert.equal(brought.rows?.length, 2);
  brought.rows!.pop();
  const refusal = await refused(linked.project.content.write(glossary, structuredClone(brought)));
  assert.equal(refusal.code, 'read-only');
  assert.equal(await readFile(join(root, 'parts/glossary.adp'), 'utf8'), table0('glos0000', 'Glossary'));
  assert.equal(linked.git('status', '--porcelain'), '');
});

test('Add makes one new file that says what the table is and one new line of its level, and Undo takes both back', async () => {
  const { git, project, item, onDisk, there, lines, staged } = await shop();
  const { item: added } = await project.solution.add(await item('side'), 'knowledgetable');
  assert.equal(added.name, 'New knowledge table');
  const file = await onDisk('side/new-knowledge-table.adp');
  assert.ok(
    file.startsWith(`id: ${added.id}\nname: "New knowledge table"\nkind: ${TABLE}\nproperties:\n`),
    file.slice(0, 120),
  );
  /* what its tool starts a new one with, and no line that is not of the form */
  const read = readTable(file);
  assert.ok('table' in read, 'error' in read ? read.error : '');
  assert.deepEqual(read.table, STARTERS.knowledgetable!('New knowledge table'));
  assert.equal(writeTable(read.identity, read.table), file);
  assert.deepEqual(lines('side/.adp'), [`+children:`, `+  - { id: ${added.id}, file: new-knowledge-table.adp }`]);
  assert.deepEqual(staged(), ['A  side/new-knowledge-table.adp', 'M  side/.adp']);
  await project.history.undo();
  assert.equal(await there('side/new-knowledge-table.adp'), false);
  assert.equal(git('status', '--porcelain'), '');
});

test('Rename writes the name in the table own file, renames the file and its entry, under the id it had; an icon is one line of the file', async () => {
  const { git, project, item, onDisk, there, lines, staged, level } = await shop();
  const risks = await item('knowledge/risks.adp');
  await project.solution.rename(risks, 'Open risks');
  assert.equal(await there('knowledge/risks.adp'), false);
  assert.equal(await onDisk('knowledge/open-risks.adp'), RISKS.replace('name: "Risks"', 'name: "Open risks"'));
  assert.deepEqual(lines('knowledge/.adp'), [
    '-  - { id: risk0000, file: risks.adp }',
    '+  - { id: risk0000, file: open-risks.adp }',
    /* and the table nobody entered is entered with it, by the id its file says */
    '+  - { id: loos0000, file: loose.adp }',
  ]);
  assert.deepEqual(staged(), ['M  knowledge/.adp', 'R  knowledge/risks.adp -> knowledge/open-risks.adp']);
  assert.equal((await level('knowledge'))[0], 'Open risks | risk0000 | ');
  await project.history.undo();
  assert.equal(git('status', '--porcelain'), '');
  assert.equal((await level('knowledge'))[0], 'Risks | risk0000 | ');

  /* an icon is said in the file, and its level is not written for it */
  const before = (await stat(join(git('rev-parse', '--show-toplevel').trim(), 'knowledge', '.adp'))).mtimeMs;
  const done = await project.solution.setIcon(await item('knowledge/risks.adp'), 'shield');
  assert.equal(done.message, 'Icon saved in knowledge/risks.adp');
  assert.deepEqual(lines('knowledge/risks.adp'), ['+icon: shield']);
  assert.deepEqual(staged(), ['M  knowledge/risks.adp']);
  assert.equal((await stat(join(git('rev-parse', '--show-toplevel').trim(), 'knowledge', '.adp'))).mtimeMs, before);
  assert.equal((await level('knowledge'))[0], 'Risks | risk0000 | shield');
  /* without one it has the icon of its kind again, and the file is as it was */
  await project.solution.setIcon(await item('knowledge/risks.adp'), '');
  assert.equal(git('status', '--porcelain'), '');
  /* the colour of its icon is said in the file as well, after the icon, and is taken off again */
  const coloured = await project.solution.setColour(await item('knowledge/risks.adp'), 'red');
  assert.equal(coloured.message, 'Colour saved in knowledge/risks.adp');
  assert.deepEqual(lines('knowledge/risks.adp'), ['+colour: red']);
  await project.solution.setIcon(await item('knowledge/risks.adp'), 'shield');
  assert.deepEqual(lines('knowledge/risks.adp'), ['+icon: shield', '+colour: red']);
  assert.equal((await stat(join(git('rev-parse', '--show-toplevel').trim(), 'knowledge', '.adp'))).mtimeMs, before);
  await project.solution.setIcon(await item('knowledge/risks.adp'), '');
  await project.solution.setColour(await item('knowledge/risks.adp'), '');
  assert.equal(git('status', '--porcelain'), '');
  /* a table nobody entered says its name and its icon in its own file all the same */
  await project.solution.setIcon(await item('knowledge/loose.adp'), 'star');
  assert.deepEqual(staged(), ['M  knowledge/loose.adp']);
});

test('a table that was renamed, given an icon or moved while it is open takes the changes of its tool as before: what the page holds of it is the file as it is now, in a second window as well', async () => {
  const { git, project, item, doc, onDisk, second } = await shop();
  const risks = await item('knowledge/risks.adp');
  await doc(risks);
  const other = await second();
  await other.doc(await other.item('knowledge/risks.adp'));
  /* a change of the tool, written on what the page holds of the table at a path */
  const adds = async (path: string, id: string): Promise<void> => {
    const at = await item(path);
    await until(
      `What the page holds of ${path} is its file`,
      async () => project.content.text(at) === (await onDisk(path)),
    );
    const table = await doc(at);
    table.rows!.push({ id, cells: [{ property: 'name', text: id }] });
    await project.content.write(at, structuredClone(table));
    assert.ok(
      (await onDisk(path)).endsWith(`  - { id: ${id}, cells: [{ property: name, text: "${id}" }] }\n`),
      `${path} does not end in the row ${id}.`,
    );
  };
  await project.solution.rename(risks, 'Open risks');
  await adds('knowledge/open-risks.adp', 'r7');
  await project.solution.setIcon(await item('knowledge/open-risks.adp'), 'shield');
  await adds('knowledge/open-risks.adp', 'r8');
  await project.solution.move(await item('knowledge/open-risks.adp'), await item('side'));
  await adds('side/open-risks.adp', 'r9');
  /* and the other window, which was told of each, writes on the table as it is now */
  const theirs = await other.item('side/open-risks.adp');
  await until(
    'The second window holds the table as its file is',
    async () => other.project.content.text(theirs) === (await onDisk('side/open-risks.adp')),
  );
  const table = await other.doc(theirs);
  table.rows!.push({ id: 'r10', cells: [{ property: 'name', text: 'Ten' }] });
  await other.project.content.write(theirs, structuredClone(table));
  assert.ok(
    (await onDisk('side/open-risks.adp')).endsWith('  - { id: r10, cells: [{ property: name, text: "Ten" }] }\n'),
  );
  /* each of them is a command, and Undo takes the last one back */
  await project.history.undo();
  assert.ok(!(await onDisk('side/open-risks.adp')).includes('id: r10'));
  assert.ok(git('status', '--porcelain').length > 0);
});

test('Move takes the file of a table to another level with its entry, and Delete takes both; Undo puts each back', async () => {
  const { git, project, item, onDisk, there, lines, staged, level } = await shop();
  await project.solution.move(await item('knowledge/risks.adp'), await item('side'));
  assert.equal(await onDisk('side/risks.adp'), RISKS);
  assert.deepEqual(lines('knowledge/.adp'), [
    '-  - { id: risk0000, file: risks.adp }',
    '-canvas:',
    '-  - { place: risk0000, x: 10, y: 20 }',
    '-  - { from: risk0000, to: mile0000 }',
    '+  - { id: loos0000, file: loose.adp }',
  ]);
  assert.deepEqual(lines('side/.adp'), ['+children:', '+  - { id: risk0000, file: risks.adp }']);
  assert.deepEqual(staged(), ['M  knowledge/.adp', 'M  side/.adp', 'R  knowledge/risks.adp -> side/risks.adp']);
  assert.deepEqual(await level('side'), ['Risks | risk0000 | ']);
  await project.history.undo();
  assert.equal(git('status', '--porcelain'), '');

  const removed = await project.solution.remove(await item('knowledge/milestones.adp'));
  assert.equal(removed.message, 'Deleted Milestones');
  assert.equal(await there('knowledge/milestones.adp'), false);
  assert.deepEqual(lines('knowledge/.adp'), [
    '-  - { id: mile0000, file: milestones.adp }',
    '+  - { id: loos0000, file: loose.adp }',
    '-  - { from: risk0000, to: mile0000 }',
  ]);
  assert.deepEqual(staged(), ['D  knowledge/milestones.adp', 'M  knowledge/.adp']);
  await project.history.undo();
  assert.equal(git('status', '--porcelain'), '');
  assert.equal(await onDisk('knowledge/milestones.adp'), FILES['knowledge/milestones.adp']);
});

test('a file that cannot be read as a table is an error in the words of the form: the table is disabled, no command and no tool changes it, no table is drawn from a part of it, and the error is gone when it is repaired as text', async () => {
  const { folder, project, item, doc, typed, errors, level } = await shop();
  const PATH = 'knowledge/risks.adp';
  const risks = await item(PATH);
  const side = await item('side');
  const whole = await doc(risks);
  const twice = RISKS.replace(
    '  - { id: r2,',
    '  - { id: r1, cells: [{ property: name, text: "Another" }] }\n  - { id: r2,',
  );
  for (const [what, text, says] of [
    ['empty', '', `${PATH} cannot be read. It is empty.`],
    ['not YAML', 'id: [\n', `${PATH} cannot be read. `],
    [
      'an unknown key',
      RISKS + 'shape: round\n',
      `${PATH} cannot be read. The file has the key "shape", which its form does not know.`,
    ],
    [
      'an entry of no form',
      RISKS + '  - { text: "nothing" }\n',
      `${PATH} cannot be read. Line 12 has the key "text", which its form does not know.`,
    ],
    [
      'two different lines with one id',
      twice,
      `${PATH} cannot be read. The row "r1" is there twice, on lines 10 and 11; take one of them out.`,
    ],
    [
      'the markers of a conflict',
      RISKS.replace('rows:\n', 'rows:\n<<<<<<< HEAD\n=======\n>>>>>>> theirs\n'),
      `${PATH} holds a conflict that is not resolved.`,
    ],
    [
      'another id than its entry',
      RISKS.replace('id: risk0000', 'id: othr0000'),
      `knowledge/.adp enters ${PATH} with the id risk0000, and ${PATH} gives it othr0000.`,
    ],
    ['gone', null, `"risks.adp" is entered in knowledge/.adp and its file, ${PATH}, is not there.`],
  ] as const) {
    await typed(PATH, text);
    await until(`The error of a file that is ${what}`, () => errors().length === 1);
    const [error] = errors();
    assert.ok(text === null ? error!.message === says : error!.message.startsWith(says), `${what}: ${error!.message}`);
    assert.equal(error!.disables, true, what);
    assert.equal(error!.action?.label, 'Open as Text', what);
    assert.ok(error!.paths.includes(text === null ? 'knowledge/.adp' : PATH), what);
    if (text !== null) {
      /* what is wrong stays visible, and no command writes the file or its level */
      const shown = project.solution.byId('risk0000');
      assert.ok(shown, `${what}: the table is no longer an element`);
      const before = await moments(folder);
      for (const asked of [
        project.solution.rename(shown, 'Other'),
        project.solution.setIcon(shown, 'star'),
        project.solution.move(shown, side),
        project.solution.remove(shown),
      ])
        assert.equal((await refused(asked)).code, 'disabled', what);
      /* its tool is handed no table, so none is drawn from a part of the file, and what it writes is refused */
      if (what !== 'another id than its entry')
        await until(`No table of a file that is ${what}`, () => project.content.doc(shown) === null);
      const tool = await project.content.write(shown, structuredClone(whole)).then(
        () => 'written',
        (error: unknown) => (error instanceof Refused ? error.code : String(error)),
      );
      assert.ok(['disabled', 'unreadable-document'].includes(tool), `${what}: ${tool}`);
      assert.deepEqual(await moments(folder), before, what);
    }
    /* repaired, the error is gone and the table is what its file says */
    await typed(PATH, RISKS);
    await until(`The error of a file that is ${what} to be gone`, () => errors().length === 0);
    assert.equal((await level('knowledge'))[0], 'Risks | risk0000 | ', what);
    await until(`The table again, after a file that was ${what}`, () => project.content.doc(risks) != null);
    assert.deepEqual(project.content.doc(risks), whole, what);
  }

  /* it is repaired as text in the page, where it shows as its text: the text editor writes the file that the table's
     own tool is refused, also where it holds the markers of a conflict */
  for (const broken of ['', RISKS.replace('rows:\n', 'rows:\n<<<<<<< HEAD\n=======\n>>>>>>> theirs\n')]) {
    await typed(PATH, broken);
    await until('The error of a file that is repaired as text', () => errors().length === 1);
    const again = await project.content.again(risks);
    assert.equal(again.text, broken);
    await project.content.save(risks, RISKS, again.version);
    await until('The error to be gone once the text is saved', () => errors().length === 0);
    assert.equal(await readFile(join(folder, PATH), 'utf8'), RISKS);
    await until('The table of the repaired file', () => project.content.doc(risks) != null);
  }
  await typed(PATH, '');
  await until('The error of an empty file', () => errors().length === 1);
  const again = await project.content.again(risks);
  await project.content.save(risks, RISKS, again.version);
  await until('The error to be gone once the text is saved', () => errors().length === 0);
  assert.equal(await readFile(join(folder, PATH), 'utf8'), RISKS);
  await until('The table of the repaired file', () => project.content.doc(risks) != null);

  /* a table nobody entered that cannot be read is an error of its file, and a file beside the elements */
  await typed('knowledge/loose.adp', 'id: [\n');
  await until('The error of a table nobody entered', () => errors().length === 1);
  assert.ok(errors()[0]!.message.startsWith('knowledge/loose.adp cannot be read. '));
  assert.equal((await level('knowledge')).length, 2);
});

test('what a page held as the text of a file that could not be read is the table once the item is a table again, whichever of the two the page was told of first', async () => {
  /* a page's store of documents on a storage that answers one file, whose item is a file of no kind for now */
  const item = { id: 'risk0000', name: 'risks.adp', kind: 'file' };
  const kinds: Record<string, object> = {
    file: { tool: 'code', stored: '' },
    knowledgetable: { tool: 'table', stored: '.adp' },
  };
  let asked = 0;
  const link = {
    of: () => () => {
      asked++;
      return Promise.resolve({
        itemId: item.id,
        revision: 1,
        text: RISKS,
        version: 'one',
        notText: '',
        readOnly: false,
        editable: true,
      });
    },
    listen: () => undefined,
    busy: () => undefined,
  };
  const solution = { byId: () => item, onArrived: () => undefined };
  const catalogue = { kind: (name: string) => kinds[name], kindsOf: () => [] };
  const content = new ContentStore(link as never, 'shop', solution as never, catalogue as never);
  /* the text arrives while the page still knows the item as a file: the file was put right a moment ago */
  await until('The text of the file', () => content.text(item as Item) === RISKS);
  assert.equal(content.doc(item as Item), null);
  /* then the hierarchy says that it is a table, and nothing more is said of its document */
  item.kind = 'knowledgetable';
  assert.deepEqual(
    content.doc<KnowledgeTableDocument>(item as Item)?.rows.map(row => row.id),
    ['r1', 'r2'],
  );
  assert.equal(content.text(item as Item), RISKS);
  assert.equal(asked, 1);
  /* and the other way round: a table that can no longer be read is its text, and no table */
  item.kind = 'file';
  assert.equal(content.doc(item as Item), null);
  assert.equal(content.text(item as Item), RISKS);
});

test('a project that holds a table and whose .gitattributes lacks the line of a table is warned of it, and one without a table is not', async () => {
  const OLD = '.adp text eol=lf merge=union\n';
  const says = `.gitattributes of the project does not hold the line "${LINE}": two people who add to one knowledge table will get a conflict.`;
  const { project, item, typed, warnings, level } = await shop({ ...FILES, '.gitattributes': OLD });
  await until('The warning of the line', () => warnings().length === 1);
  assert.deepEqual(
    warnings().map(warning => [warning.message, warning.paths]),
    [[says, ['.gitattributes']]],
  );
  /* with the line it is gone */
  await typed('.gitattributes', LINE + '\n');
  await until('The warning to be gone', () => warnings().length === 0);

  /* a project without a table is as it was, until it gets one */
  const none = await shop({
    '.adp': adp('root0000', 'Shop', 'structure-solution', ['id: side0000, folder: side']),
    '.gitignore': FILES['.gitignore']!,
    '.gitattributes': OLD,
    'side/.adp': SIDE,
  });
  await none.item('side');
  await none.project.status.load();
  assert.deepEqual(none.warnings(), []);
  await none.project.solution.add(await none.item('side'), 'knowledgetable');
  await until('The warning once a table is there', () => none.warnings().length === 1);
  assert.equal(none.warnings()[0]!.message, says);
  void [project, item, level];
});
