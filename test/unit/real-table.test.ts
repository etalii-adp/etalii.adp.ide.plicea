/* A knowledge table in a real workspace (spec 098, phase 1; spec 096 FR-009, FR-017, FR-024 to FR-026): the table is one
   file `<name>.adp` that says its id, name, kind and icon itself, and its level names that file in one line. Adding,
   renaming, moving and deleting one and giving it an icon write that file and that line and nothing else, each taken
   back by one Undo. A file that cannot be read as a table is an error in the words of the form: the table is disabled,
   no command changes it, it is repaired as text, and the error is gone when it reads again. */
import assert from 'node:assert/strict';
import { readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { Storage, type Item } from '../../src/storage';
import { readTable, writeTable } from '../../src/storage/disk/table';
import { STARTERS } from '../../src/tools/adp/tools-starters';
import { adp, commit, moments, tempFolder, write } from './on-disk';
import { CODE, page, PASSWORD, program, SILENT } from './program';
import { refused, soon } from './support';

const TABLE = 'adp/knowledge-designer@0.0.1';
const LINE = '*.adp text eol=lf merge=union';
/* a table as its file holds it */
const table = (id: string, name: string, icon?: string): string =>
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
const RISKS = table('risk0000', 'Risks');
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
  'knowledge/milestones.adp': table('mile0000', 'Milestones', 'flag'),
  /* a table nobody entered: an element all the same, by the id its file says */
  'knowledge/loose.adp': table('loos0000', 'Loose ends'),
  'side/.adp': SIDE,
};

async function until(what: string, is: () => boolean | Promise<boolean>): Promise<void> {
  for (let tries = 0; !(await is()); tries++) {
    assert.ok(tries < 600, `${what} did not come about.`);
    await soon();
  }
}
/* a page of somebody who is signed in on a program, with the project open */
async function shop(files: Record<string, string> = FILES) {
  const folder = join(await tempFolder('table'), 'shop');
  await write(folder, files);
  const git = commit(folder);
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
    git,
    workspace,
    storage,
    project,
    item,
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

test('a knowledge table of a clone is an element by what its own file says, entered or not, and it opens as text', async () => {
  const { storage, project, item, level, errors, warnings } = await shop();
  await until('The project to be read', async () => (await level('knowledge')).length === 3);
  assert.deepEqual(await level('knowledge'), [
    'Risks | risk0000 | ',
    'Milestones | mile0000 | flag',
    'Loose ends | loos0000 | ',
  ]);
  const risks = await item('knowledge/risks.adp');
  assert.equal(risks.kind, 'knowledgetable');
  assert.deepEqual([errors(), warnings()], [[], []]);
  /* until its tool reads real files, the table is shown as the text of its file */
  assert.equal(storage.catalogue.kind(risks.kind).tool, 'code');
  await until('The text of the table', () => project.content.text(risks) === RISKS);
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
  /* a table nobody entered says its name and its icon in its own file all the same */
  await project.solution.setIcon(await item('knowledge/loose.adp'), 'star');
  assert.deepEqual(staged(), ['M  knowledge/loose.adp']);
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

test('a file that cannot be read as a table is an error in the words of the form: the table is disabled, no command changes it, and the error is gone when it is repaired as text', async () => {
  const { folder, project, item, typed, errors, level } = await shop();
  const PATH = 'knowledge/risks.adp';
  const risks = await item(PATH);
  const side = await item('side');
  await until('The text of the table', () => project.content.text(risks) === RISKS);
  const twice = RISKS.replace(
    '  - { id: r2,',
    '  - { id: r1, cells: [{ property: name, text: "Another" }] }\n  - { id: r2,',
  );
  for (const [what, text, says] of [
    ['empty', '', `${PATH} cannot be read. It is empty.`],
    ['not YAML', 'id: [\n', `${PATH} cannot be read. `],
    [
      'an unknown key',
      RISKS + 'colour: red\n',
      `${PATH} cannot be read. The file has the key "colour", which its form does not know.`,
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
      assert.deepEqual(await moments(folder), before, what);
    }
    /* repaired, the error is gone and the table is what its file says */
    await typed(PATH, RISKS);
    await until(`The error of a file that is ${what} to be gone`, () => errors().length === 0);
    assert.equal((await level('knowledge'))[0], 'Risks | risk0000 | ', what);
  }

  /* it is repaired as text in the page: the text editor writes the file an error disables for its tool */
  await typed(PATH, '');
  await until('The error of an empty file', () => errors().length === 1);
  const again = await project.content.again(risks);
  assert.equal(again.text, '');
  await project.content.save(risks, RISKS, again.version);
  await until('The error to be gone once the text is saved', () => errors().length === 0);
  assert.equal(await readFile(join(folder, PATH), 'utf8'), RISKS);

  /* a table nobody entered that cannot be read is an error of its file, and a file beside the elements */
  await typed('knowledge/loose.adp', 'id: [\n');
  await until('The error of a table nobody entered', () => errors().length === 1);
  assert.ok(errors()[0]!.message.startsWith('knowledge/loose.adp cannot be read. '));
  assert.equal((await level('knowledge')).length, 2);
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
