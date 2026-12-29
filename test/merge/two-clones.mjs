/* Measures, with git itself, what two people get who each change the same level and then merge:
   node test/merge/two-clones.mjs [rounds] [--without-union] [--keep]

   It makes a repository and two clones of it in a temporary folder. In every round each clone changes the .adp of the
   same folder through the writer of src/core/disk, commits, and one merges the other's commit with git. A round
   is good when the merge ended without a conflict and the merged file reads as what both meant. The rounds go through
   the pairs of changes below, so ten rounds try each of them twice, each on what the round before left.

   Then the same for a knowledge table, which is one file `<name>.adp` with every property, view and row on a line of
   its own: in every round each clone changes the same table through the writer of src/tools/adp-users/knowledge-designer/0.0.1/disk/disk.ts. Then
   ten tries in which each of the two adds a row and a property to the table, which is what spec 098 counts (SC-003).
   And once the two each change the same row, which no merge can decide: git keeps both lines, and the table is an
   error that names the row and the two lines.

   And the same for a Scribbles document, which is one file `<name>.adp` with every object on a line of its own: ten
   tries in which each of the two adds a stroke and a shape to the same drawing, which is what spec 100 counts
   (SC-003). Then one moves a shape while the other recolours a connection line that is on it, which are two lines of
   the file and merge (SC-004). And once the two each move the same object, which gives the error that names the object
   and both lines.

   And the same for a data folder (spec 101): ten tries in which each of the two adds a user, which is a folder and a
   line of users/.adp. And once the two each change another key of one user's account, which is one line: git keeps
   both, and the file is an error that names the two lines.

   --without-union leaves merge=union out of .gitattributes: the control, which shows what git does by itself.
   It exits with 0 when every round was good. */
import '../temp-folder.mjs';
import { build } from 'esbuild';
import { toolSources } from '../../scripts/tools.mjs';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const rounds = Number(args.find(arg => /^\d+$/.test(arg)) ?? 10);
const union = !args.includes('--without-union');
const keep = args.includes('--keep');

/* the writer and the reader, as the program and the storage in the page have them */
const bundle = resolve('test/out/merge/disk.mjs');
await build({
  /* a module is read by its name as its .ts file, a template only by its extension (README, Templates) */
  resolveExtensions: ['.ts', '.tsx', '.mjs', '.js', '.json'],
  stdin: {
    contents: [
      "import './test/unit/tools-given';",
      "export * from './src/core/disk/settings';",
      "export * from './src/core/disk/write-settings';",
      "export * from './src/core/disk/root-files';",
      "export * from './src/tools/adp-users/knowledge-designer/0.0.1/disk/disk';",
      "export { readScribbles, writeScribbles } from './src/tools/adp-users/knowledge-scribbles/0.0.1/disk/disk';",
      "export { readLevel } from './src/core/disk/level-reading';",
      "export { hasConflictMarkers } from './src/core/disk/errors';",
      "export { newShortGuid } from './src/core/storage/ids';",
    ].join('\n'),
    resolveDir: process.cwd(),
    loader: 'ts',
  },
  outfile: bundle,
  bundle: true,
  plugins: [toolSources()],
  packages: 'external',
  platform: 'node',
  format: 'esm',
  target: 'node22',
  logLevel: 'warning',
});
const disk = await import(pathToFileURL(bundle).href);

const QUERY = 'adp/data-query-sql@0.0.1';
const GROUP = 'adp/structure-group@0.0.1';
const TABLE = 'adp/knowledge-designer@0.0.1';
const SCRIBBLES = 'adp/knowledge-scribbles@0.0.1';
const KINDS = [
  { name: 'data-query-sql', type: QUERY, storedSuffix: '.sql', storedFiles: [], storedInside: false },
  { name: 'structure-group', type: GROUP, storedSuffix: '', storedFiles: [], storedInside: false },
  { name: 'knowledge-designer', type: TABLE, storedSuffix: '.adp', storedFiles: [], storedInside: false },
  { name: 'knowledge-scribbles', type: SCRIBBLES, storedSuffix: '.adp', storedFiles: [], storedInside: false },
];

const home = mkdtempSync(join(tmpdir(), 'adp-merge-'));
/* nothing of the computer's own git settings decides the outcome */
const noSettings = join(home, 'no-settings');
writeFileSync(noSettings, '');
const env = { ...process.env, GIT_CONFIG_GLOBAL: noSettings, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };
function git(cwd, ...words) {
  const run = spawnSync('git', words, { cwd, env, encoding: 'utf8' });
  return { ok: run.status === 0, out: run.stdout + run.stderr };
}
function must(cwd, ...words) {
  const run = git(cwd, ...words);
  if (!run.ok) {
    throw new Error(`git ${words.join(' ')} failed in ${cwd}:\n${run.out}`);
  }
  return run.out;
}

/* ---- a level's .adp in a clone, read and written as the program does ------------------------------------------ */

const LEVEL = 'data';
const read = (clone, folder = LEVEL) => {
  const got = disk.readSettings(readFileSync(join(clone, folder, '.adp'), 'utf8'));
  if ('error' in got) {
    throw new Error(`${folder}/.adp of ${clone} cannot be read: ${got.error}`);
  }
  return got.settings;
};
const write = (clone, folder, settings) => {
  mkdirSync(join(clone, folder), { recursive: true });
  writeFileSync(join(clone, folder, '.adp'), disk.writeSettings(settings));
};
const group = (id, name) => ({ header: [], id, name, kind: GROUP, children: [], canvas: [] });

/* what one person does in a round: each returns what the merged level must hold */
const does = {
  /* a file element, entered as the last line of the list */
  element(clone, who, round) {
    const id = disk.newShortGuid();
    const file = `${who}-${round}.sql`;
    writeFileSync(join(clone, LEVEL, file), `select '${who}', ${round};\n`);
    const level = read(clone);
    level.children.push({ id, file, name: `${who} ${round}`, kind: QUERY });
    write(clone, LEVEL, level);
    return merged =>
      merged.children.some(entry => entry.id === id && entry.file === file) ? [] : [`no element ${file}`];
  },
  /* a folder element with its own .adp */
  folder(clone, who, round) {
    const id = disk.newShortGuid();
    const folder = `${who}-${round}`;
    write(clone, `${LEVEL}/${folder}`, group(id, `${who} ${round}`));
    const level = read(clone);
    level.children.push({ id, folder });
    write(clone, LEVEL, level);
    return merged =>
      merged.children.some(entry => entry.id === id && entry.folder === folder) ? [] : [`no folder ${folder}`];
  },
  /* the place of the element that was last added, or of a new one in a level that has none */
  place(clone, who, round) {
    const level = read(clone);
    const at = level.children.at(-1);
    if (!at) {
      return does.element(clone, who, round);
    }
    const line = { place: at.id, x: round * 10, y: who.length };
    const earlier = level.canvas.findIndex(other => 'place' in other && other.place === at.id);
    if (earlier < 0) {
      level.canvas.push(line);
    } else {
      level.canvas[earlier] = line;
    }
    write(clone, LEVEL, level);
    /* two people who each move the same element: one of the two places holds, which a merge cannot decide */
    return merged =>
      merged.canvas.some(other => 'place' in other && other.place === at.id) ? [] : [`no place of ${at.id}`];
  },
  /* an arrow from the first element to the last */
  arrow(clone) {
    const level = read(clone);
    if (level.children.length < 2) {
      return () => [];
    }
    const line = { from: level.children[0].id, to: level.children.at(-1).id };
    if (!level.canvas.some(other => 'from' in other && other.from === line.from && other.to === line.to)) {
      level.canvas.push(line);
    }
    write(clone, LEVEL, level);
    return merged =>
      merged.canvas.some(other => 'from' in other && other.from === line.from && other.to === line.to)
        ? []
        : ['an arrow is gone'];
  },
  /* a note, with a text of several lines that starts as the other person's does */
  note(clone, who, round) {
    const level = read(clone);
    const note = disk.newShortGuid();
    const text = `# To do\n\n- [ ] ${who} in round ${round}\n- [ ] "quoted": yes\n`;
    level.canvas.push({
      note,
      by: who,
      at: `2026-12-01T20:${String(round).padStart(2, '0')}:00Z`,
      colour: 'yellow',
      box: { x: 0, y: 0, width: 240, height: 120 },
      text,
    });
    write(clone, LEVEL, level);
    return merged =>
      merged.canvas.some(other => 'note' in other && other.note === note && other.text === text)
        ? []
        : [`no note of ${who}`];
  },
  /* another name for the level */
  rename(clone, who, round) {
    const level = read(clone);
    level.name = `Data of round ${round}`;
    write(clone, LEVEL, level);
    return merged => (merged.name === level.name ? [] : [`the level is called ${merged.name}`]);
  },
};
/* the pairs of changes: what the one does, and what the other does */
const CASES = [
  ['an element each', ['element'], ['element']],
  ['an element and its place each', ['element', 'place'], ['element', 'place']],
  ['a folder, an arrow and a note each', ['folder', 'arrow', 'note'], ['folder', 'arrow', 'note']],
  ['an element, a place and a note each', ['element', 'place', 'note'], ['note', 'place', 'element']],
  [
    'one adds an element and a note, the other renames the level and adds a folder',
    ['element', 'note'],
    ['rename', 'folder'],
  ],
];

/* ---- a knowledge table in a clone, read and written as the program does ---------------------------------------- */

const KNOWLEDGE = 'knowledge';
const RISKS = 'risks.adp';
const tableText = clone => readFileSync(join(clone, KNOWLEDGE, RISKS), 'utf8');
const readTable = clone => {
  const got = disk.readTable(tableText(clone));
  if ('error' in got) {
    throw new Error(`${KNOWLEDGE}/${RISKS} of ${clone} cannot be read: ${got.error}`);
  }
  return got;
};
const writeTable = (clone, { identity, table }) => {
  writeFileSync(join(clone, KNOWLEDGE, RISKS), disk.writeTable(identity, table));
};
const cellOf = (row, property) => (row.cells ?? []).find(cell => cell.property === property);
/* what one person does to the table in a round: each returns what the merged table must hold */
const tabled = {
  row(clone, who, round) {
    const kept = readTable(clone);
    const id = `${who}-${round}`;
    const text = `A risk "${who}" saw in round ${round}: it has a colon`;
    kept.table.rows.push({ id, cells: [{ property: 'name', text }] });
    writeTable(clone, kept);
    return ({ table }) =>
      table.rows.some(row => row.id === id && cellOf(row, 'name')?.text === text) ? [] : [`no row ${id}`];
  },
  property(clone, who, round) {
    const kept = readTable(clone);
    const id = `p-${who}-${round}`;
    kept.table.properties.push({
      id,
      name: `Of ${who} ${round}`,
      type: 'selection',
      options: [
        { id: 'high', name: 'High', colour: 'red' },
        { id: 'low', name: 'Low' },
      ],
    });
    /* and the row that was last added chooses from it */
    const row = kept.table.rows.at(-1);
    row.cells = [...(row.cells ?? []).filter(cell => cell.property !== id), { property: id, option: 'high' }];
    writeTable(clone, kept);
    return ({ table }) =>
      table.properties.some(property => property.id === id && property.options?.length === 2)
        ? []
        : [`no property ${id}`];
  },
  view(clone, who, round) {
    const kept = readTable(clone);
    const id = `v-${who}-${round}`;
    kept.table.views.push({
      id,
      name: `Open, by ${who}`,
      sorts: [{ property: 'name', direction: 'descending' }],
      filter: [{ property: 'handled', operator: 'is-not-checked' }],
    });
    writeTable(clone, kept);
    return ({ table }) =>
      table.views.some(view => view.id === id && view.sorts?.length === 1) ? [] : [`no view ${id}`];
  },
  /* a row that was there before either of them, the first that is not handled yet, is handled */
  handle(clone) {
    const kept = readTable(clone);
    const row = kept.table.rows.find(one => !cellOf(one, 'handled')?.checked);
    row.cells = [...(row.cells ?? []), { property: 'handled', checked: true }];
    writeTable(clone, kept);
    return ({ table }) =>
      cellOf(
        table.rows.find(one => one.id === row.id),
        'handled',
      )?.checked
        ? []
        : [`the row ${row.id} is not handled`];
  },
  /* another name and an icon for the table, which its own file says */
  rename(clone, who, round) {
    const kept = readTable(clone);
    kept.identity.name = `Risks of round ${round}`;
    kept.identity.icon = 'shield';
    writeTable(clone, kept);
    return ({ identity }) =>
      identity.name === kept.identity.name && identity.icon === 'shield'
        ? []
        : [`the table is called ${identity.name}`];
  },
};
const TABLE_CASES = [
  ['a row each', ['row'], ['row']],
  ['a row and a property each', ['row', 'property'], ['row', 'property']],
  ['a view and a row each', ['view', 'row'], ['row', 'view']],
  ['one handles an earlier row, the other adds a row and a property', ['handle'], ['row', 'property']],
  ['one renames the table and gives it an icon, the other adds a row', ['rename'], ['row']],
];

/* ---- a Scribbles document in a clone, read and written as the program does ------------------------------------- */

const SKETCHES = 'sketches';
const BOARD = 'board.adp';
const drawingText = clone => readFileSync(join(clone, SKETCHES, BOARD), 'utf8');
const readDrawing = clone => {
  const got = disk.readScribbles(drawingText(clone));
  if ('error' in got) {
    throw new Error(`${SKETCHES}/${BOARD} of ${clone} cannot be read: ${got.error}`);
  }
  return got;
};
const writeDrawing = (clone, { identity, drawing }) => {
  writeFileSync(join(clone, SKETCHES, BOARD), disk.writeScribbles(identity, drawing));
};
/* the id of what a person draws in a round: ten characters, as an object has them */
const drawnId = (type, who, round) => `${type}${who}${String(round).padStart(6, '0')}`;
/* what one person draws in a round: each returns what the merged drawing must hold */
const drawn = {
  stroke(clone, who, round) {
    const kept = readDrawing(clone);
    const id = drawnId('s', who, round);
    const points = [0, 4.1, 22.5, 0, 61, 9.2, 98.4 + round, 2];
    kept.drawing.objects.push({
      id,
      type: 'stroke',
      order: kept.drawing.objects.length + 1,
      x: 10 * round,
      y: who === 'one' ? 20 : 220,
      width: 98.4 + round,
      height: 9.2,
      pen: who === 'one' ? 'marker' : 'brush',
      colour: who === 'one' ? 'yellow' : '#ff00aa',
      points,
      ...(who === 'one' ? {} : { widths: [0.5, 1, 1.6, 0.4] }),
    });
    writeDrawing(clone, kept);
    return ({ drawing }) =>
      drawing.objects.some(object => object.id === id && object.points?.join() === points.join())
        ? []
        : [`no stroke ${id}`];
  },
  shape(clone, who, round) {
    const kept = readDrawing(clone);
    const id = drawnId('h', who, round);
    const text = `Of ${who}: round ${round}, "quoted"`;
    kept.drawing.objects.push({
      id,
      type: 'shape',
      order: kept.drawing.objects.length + 1,
      x: 10 * round,
      y: who === 'one' ? 60 : 260,
      width: 160,
      height: 80,
      primitive: who === 'one' ? 'basic/rounded-rectangle' : 'flowchart/database',
      fill: 'blue',
      text,
    });
    writeDrawing(clone, kept);
    return ({ drawing }) =>
      drawing.objects.some(object => object.id === id && object.text === text) ? [] : [`no shape ${id}`];
  },
};

/* ---- the repository and its two clones ------------------------------------------------------------------------ */

const origin = join(home, 'origin.git');
must(home, 'init', '--quiet', '--bare', '--initial-branch=main', origin);
const clones = {};
for (const [who, lineEnds] of [
  ['one', 'true'],
  ['two', 'false'],
]) {
  const clone = (clones[who] = join(home, who));
  must(home, 'clone', '--quiet', origin, clone);
  must(clone, 'config', 'user.name', who);
  must(clone, 'config', 'user.email', `${who}@example.invalid`);
  /* one clone as Git for Windows sets it up, one as the other systems do */
  must(clone, 'config', 'core.autocrlf', lineEnds);
}
{
  const clone = clones.one;
  const root = {
    header: [],
    id: disk.newShortGuid(),
    name: 'Merged',
    kind: 'adp/structure-solution@0.0.1',
    children: [],
    canvas: [],
  };
  const level = group(disk.newShortGuid(), 'Data');
  root.children.push({ id: level.id, folder: LEVEL });
  write(clone, '.', root);
  write(clone, LEVEL, level);
  writeFileSync(join(clone, disk.IGNORE_FILE), disk.newIgnoreFile());
  writeFileSync(join(clone, disk.ATTRIBUTES_FILE), union ? disk.newAttributesFile() : '*.adp text eol=lf\n');
  /* a level with one knowledge table, which is a file that says what it is */
  const knowledge = group(disk.newShortGuid(), 'Knowledge');
  const risks = disk.newShortGuid();
  knowledge.children.push({ id: risks, file: RISKS });
  root.children.push({ id: knowledge.id, folder: KNOWLEDGE });
  write(clone, '.', root);
  write(clone, KNOWLEDGE, knowledge);
  writeTable(clone, {
    identity: { header: [], id: risks, name: 'Risks', kind: TABLE },
    table: {
      properties: [
        { id: 'name', name: 'Name', type: 'text', title: true },
        { id: 'handled', name: 'Handled', type: 'checkbox' },
      ],
      views: [{ id: 'all', name: 'All' }],
      rows: [{ id: 'first', cells: [{ property: 'name', text: 'The first risk' }] }],
    },
  });
  /* and a level with one Scribbles document, which is a file that says what it is too */
  const sketches = group(disk.newShortGuid(), 'Sketches');
  const board = disk.newShortGuid();
  sketches.children.push({ id: board, file: BOARD });
  root.children.push({ id: sketches.id, folder: SKETCHES });
  write(clone, '.', root);
  write(clone, SKETCHES, sketches);
  writeDrawing(clone, {
    identity: { header: [], id: board, name: 'Board', kind: SCRIBBLES },
    drawing: {
      objects: [
        { id: 'first00001', type: 'stroke', order: 1, x: 0, y: 0, width: 40, height: 10, points: [0, 0, 40, 10] },
      ],
    },
  });
  must(clone, 'checkout', '--quiet', '-B', 'main');
  must(clone, 'add', '--all');
  must(clone, 'commit', '--quiet', '-m', 'A project');
  must(clone, 'push', '--quiet', '--set-upstream', origin, 'main');
  must(clones.two, 'fetch', '--quiet', 'origin');
  must(clones.two, 'checkout', '--quiet', '-B', 'main', 'origin/main');
}

/* what the folder of the level holds, as the reader of a level is handed it */
const listing = clone =>
  readdirSync(join(clone, LEVEL), { withFileTypes: true }).map(entry => {
    const own = entry.isDirectory() && existsSync(join(clone, LEVEL, entry.name, '.adp'));
    return {
      name: entry.name,
      folder: entry.isDirectory(),
      ...(own ? { own: disk.readSettings(readFileSync(join(clone, LEVEL, entry.name, '.adp'), 'utf8')) } : {}),
    };
  });

let good = 0;
console.log(
  `${rounds} rounds, ${union ? 'with' : 'WITHOUT'} merge=union for .adp, git ${must(home, '--version').trim().split(' ').pop()}`,
);
for (let round = 1; round <= rounds; round++) {
  const [what, first, second] = CASES[(round - 1) % CASES.length];
  /* who merges whom turns every round */
  const [pushes, merges] = round % 2 ? ['one', 'two'] : ['two', 'one'];
  const expected = [];
  for (const [who, steps] of [
    [pushes, first],
    [merges, second],
  ]) {
    for (const step of steps) {
      expected.push(does[step](clones[who], who, round));
    }
    must(clones[who], 'add', '--all');
    must(clones[who], 'commit', '--quiet', '-m', `Round ${round}: ${what}`);
  }
  must(clones[pushes], 'push', '--quiet', origin, 'main');
  must(clones[merges], 'fetch', '--quiet', 'origin');
  const merge = git(clones[merges], 'merge', '--no-edit', 'origin/main');
  const problems = [];
  const text = readFileSync(join(clones[merges], LEVEL, '.adp'), 'utf8');
  if (!merge.ok) {
    problems.push('git ended the merge with a conflict');
  }
  if (must(clones[merges], 'ls-files', '--unmerged').trim()) {
    problems.push('git lists files as unmerged');
  }
  if (disk.hasConflictMarkers(text)) {
    problems.push('the file holds the markers of a conflict');
  }
  if (text.includes('\r')) {
    problems.push('the file has Windows line endings');
  }
  const got = disk.readSettings(text);
  if ('error' in got) {
    problems.push(`the merged file cannot be read: ${got.error}`);
  } else {
    for (const check of expected) {
      problems.push(...check(got.settings));
    }
    const level = disk.readLevel(LEVEL, got.settings, listing(clones[merges]), KINDS);
    problems.push(...level.errors.map(error => error.message));
    if (level.items.some(item => !item.entered)) {
      problems.push('a file or a folder of the level is not entered');
    }
    /* written by the program at its next change, the file is clean, and holds the same */
    const clean = disk.readSettings(disk.writeSettings(got.settings));
    if ('error' in clean || JSON.stringify(clean.settings) !== JSON.stringify(got.settings)) {
      problems.push('written again, it reads as something else');
    }
  }
  if (!merge.ok) {
    must(clones[merges], 'merge', '--abort');
  } else {
    must(clones[merges], 'push', '--quiet', origin, 'main');
    must(clones[pushes], 'pull', '--quiet', '--ff-only', origin, 'main');
  }
  if (!problems.length) {
    good++;
  }
  /* whether git left the file as the program writes it, or with a list twice or a line under the other list, which
     the program reads all the same and writes clean at its next change */
  const left =
    'settings' in got && disk.writeSettings(got.settings) !== text ? ', to be written clean at the next change' : '';
  const size =
    'settings' in got
      ? `${got.settings.children.length} elements, ${got.settings.canvas.length} on the canvas${left}`
      : '';
  console.log(`${problems.length ? 'NOT GOOD' : 'good'}  round ${round}: ${what}; ${merges} merged ${pushes}; ${size}`);
  for (const problem of problems) {
    console.log(`          ${problem}`);
  }
  /* a round that was not good leaves the two apart: the next one starts from what the one who pushed has */
  if (!merge.ok) {
    must(clones[merges], 'reset', '--quiet', '--hard', 'origin/main');
  }
}
console.log(`${good} of ${rounds} merges ended without a conflict and read as both people meant.`);

/* ---- the same for one knowledge table -------------------------------------------------------------------------- */

/* what the folder of the table holds, as the reader of a level is handed it */
const tableListing = clone =>
  readdirSync(join(clone, KNOWLEDGE), { withFileTypes: true }).map(entry => ({
    name: entry.name,
    folder: entry.isDirectory(),
    ...(entry.name === RISKS ? { document: disk.readTable(tableText(clone)) } : {}),
  }));
/* One round on the table: each clone does its part, each commits, and one merges the other. It answers whether the
   merge ended without a conflict and the table reads as both meant. */
function tableRound(round, [what, first, second]) {
  const [pushes, merges] = round % 2 ? ['one', 'two'] : ['two', 'one'];
  const expected = [];
  for (const [who, steps] of [
    [pushes, first],
    [merges, second],
  ]) {
    for (const step of steps) {
      expected.push(tabled[step](clones[who], who, round));
    }
    must(clones[who], 'add', '--all');
    must(clones[who], 'commit', '--quiet', '-m', `Table round ${round}: ${what}`);
  }
  must(clones[pushes], 'push', '--quiet', origin, 'main');
  must(clones[merges], 'fetch', '--quiet', 'origin');
  const merge = git(clones[merges], 'merge', '--no-edit', 'origin/main');
  const problems = [];
  const text = tableText(clones[merges]);
  if (!merge.ok) {
    problems.push('git ended the merge with a conflict');
  }
  if (must(clones[merges], 'ls-files', '--unmerged').trim()) {
    problems.push('git lists files as unmerged');
  }
  if (disk.hasConflictMarkers(text)) {
    problems.push('the file holds the markers of a conflict');
  }
  if (text.includes('\r')) {
    problems.push('the file has Windows line endings');
  }
  const got = disk.readTable(text);
  if ('error' in got) {
    problems.push(`the merged table cannot be read: ${got.error}`);
  } else {
    for (const check of expected) {
      problems.push(...check(got));
    }
    /* its level still enters it, by the id the file says */
    const level = disk.readLevel(KNOWLEDGE, read(clones[merges], KNOWLEDGE), tableListing(clones[merges]), KINDS);
    problems.push(...level.errors.map(error => error.message));
    if (!level.items.some(item => item.adp && item.id === got.identity.id)) {
      problems.push('the table is no element');
    }
    /* written by the program at its next change, the file is clean, and holds the same */
    const clean = disk.readTable(disk.writeTable(got.identity, got.table));
    if ('error' in clean || JSON.stringify(clean) !== JSON.stringify(got)) {
      problems.push('written again, it reads as something else');
    }
  }
  if (!merge.ok) {
    must(clones[merges], 'merge', '--abort');
  } else {
    must(clones[merges], 'push', '--quiet', origin, 'main');
    must(clones[pushes], 'pull', '--quiet', '--ff-only', origin, 'main');
  }
  const left =
    'table' in got && disk.writeTable(got.identity, got.table) !== text
      ? ', to be written clean at the next change'
      : '';
  const size =
    'table' in got
      ? `${got.table.properties.length} properties, ${got.table.views.length} views, ${got.table.rows.length} rows${left}`
      : '';
  console.log(`${problems.length ? 'NOT GOOD' : 'good'}  round ${round}: ${what}; ${merges} merged ${pushes}; ${size}`);
  for (const problem of problems) {
    console.log(`          ${problem}`);
  }
  if (!merge.ok) {
    must(clones[merges], 'reset', '--quiet', '--hard', 'origin/main');
  }
  return problems.length === 0;
}
let tables = 0;
console.log(`${rounds} rounds on one knowledge table, ${union ? 'with' : 'WITHOUT'} merge=union for *.adp`);
for (let round = 1; round <= rounds; round++) {
  if (tableRound(round, TABLE_CASES[(round - 1) % TABLE_CASES.length])) {
    tables++;
  }
}
console.log(`${tables} of ${rounds} merges of the table ended without a conflict and read as both people meant.`);

/* And what spec 098 counts (SC-003): two clones that each add a row and a property to the table, ten tries, each on
   what the try before left. */
const TRIES = 10;
const BOTH = TABLE_CASES.find(([, first, second]) => [first, second].every(steps => steps.join() === 'row,property'));
let both = 0;
console.log(`${TRIES} tries in which each adds a row and a property to the table`);
for (let round = rounds + 1; round <= rounds + TRIES; round++) {
  if (tableRound(round, BOTH)) {
    both++;
  }
}
console.log(
  `${both} of ${TRIES} merges of a row and a property each ended without a conflict, and the table holds both.`,
);

/* Two people who each change the same row: no merge can say whose change holds. With merge=union git keeps both
   lines, and the table is an error that names the row and the two lines, for a person to take one out. */
let same = !union;
if (union) {
  const said = [];
  for (const who of ['one', 'two']) {
    const kept = readTable(clones[who]);
    kept.table.rows[0].cells = [{ property: 'name', text: `The first risk, as ${who} has it` }];
    writeTable(clones[who], kept);
    must(clones[who], 'add', '--all');
    must(clones[who], 'commit', '--quiet', '-m', `The first row, by ${who}`);
  }
  must(clones.one, 'push', '--quiet', origin, 'main');
  must(clones.two, 'fetch', '--quiet', 'origin');
  const merge = git(clones.two, 'merge', '--no-edit', 'origin/main');
  const text = tableText(clones.two);
  const got = disk.readTable(text);
  if (!merge.ok) {
    said.push('git ended the merge with a conflict');
  }
  if (disk.hasConflictMarkers(text)) {
    said.push('the file holds the markers of a conflict');
  }
  const found =
    'error' in got
      ? /^The row "first" is there twice, on lines (\d+) and (\d+); take one of them out\.$/.exec(got.error)
      : null;
  if (!found) {
    said.push(`the table reads as: ${'error' in got ? got.error : 'a table, with one of the two changes lost'}`);
  } else {
    const lines = text.split('\n');
    const [a, b] = [lines[Number(found[1]) - 1], lines[Number(found[2]) - 1]];
    for (const who of ['one', 'two']) {
      if (![a, b].some(line => line.includes(`as ${who} has it`))) {
        said.push(`neither line is the change of ${who}`);
      }
    }
    /* with one of the two taken out, it is a table again */
    const repaired = disk.readTable(lines.filter((_, at) => at !== Number(found[1]) - 1).join('\n'));
    if ('error' in repaired) {
      said.push(`with one line taken out it still cannot be read: ${repaired.error}`);
    }
  }
  same = said.length === 0;
  console.log(`${same ? 'good' : 'NOT GOOD'}  two changes of one row: ${'error' in got ? got.error : 'no error'}`);
  for (const problem of said) {
    console.log(`          ${problem}`);
  }
}

/* ---- the same for one Scribbles document ----------------------------------------------------------------------- */

/* what the folder of the drawing holds, as the reader of a level is handed it */
const drawingListing = clone =>
  readdirSync(join(clone, SKETCHES), { withFileTypes: true }).map(entry => ({
    name: entry.name,
    folder: entry.isDirectory(),
    ...(entry.name === BOARD ? { document: disk.readScribbles(drawingText(clone)) } : {}),
  }));
/* One try on the drawing: each clone draws a stroke and a shape, each commits, and one merges the other. It answers
   whether the merge ended without a conflict and the drawing holds all four. */
function drawingRound(round) {
  const [pushes, merges] = round % 2 ? ['one', 'two'] : ['two', 'one'];
  const before = readDrawing(clones[merges]).drawing.objects.length;
  const expected = [];
  for (const who of [pushes, merges]) {
    for (const step of ['stroke', 'shape']) {
      expected.push(drawn[step](clones[who], who, round));
    }
    must(clones[who], 'add', '--all');
    must(clones[who], 'commit', '--quiet', '-m', `Drawing try ${round}: a stroke and a shape`);
  }
  must(clones[pushes], 'push', '--quiet', origin, 'main');
  must(clones[merges], 'fetch', '--quiet', 'origin');
  const merge = git(clones[merges], 'merge', '--no-edit', 'origin/main');
  const problems = [];
  const text = drawingText(clones[merges]);
  if (!merge.ok) {
    problems.push('git ended the merge with a conflict');
  }
  if (must(clones[merges], 'ls-files', '--unmerged').trim()) {
    problems.push('git lists files as unmerged');
  }
  if (disk.hasConflictMarkers(text)) {
    problems.push('the file holds the markers of a conflict');
  }
  if (text.includes('\r')) {
    problems.push('the file has Windows line endings');
  }
  const got = disk.readScribbles(text);
  if ('error' in got) {
    problems.push(`the merged drawing cannot be read: ${got.error}`);
  } else {
    for (const check of expected) {
      problems.push(...check(got));
    }
    if (got.drawing.objects.length !== before + 4) {
      problems.push(`it holds ${got.drawing.objects.length} objects, and held ${before} before the four`);
    }
    /* its level still enters it, by the id the file says */
    const level = disk.readLevel(SKETCHES, read(clones[merges], SKETCHES), drawingListing(clones[merges]), KINDS);
    problems.push(...level.errors.map(error => error.message));
    if (!level.items.some(item => item.adp && item.id === got.identity.id)) {
      problems.push('the drawing is no element');
    }
    /* written by the program at its next change, the file is clean, and holds the same */
    const clean = disk.readScribbles(disk.writeScribbles(got.identity, got.drawing));
    if ('error' in clean || JSON.stringify(clean) !== JSON.stringify(got)) {
      problems.push('written again, it reads as something else');
    }
  }
  if (!merge.ok) {
    must(clones[merges], 'merge', '--abort');
  } else {
    must(clones[merges], 'push', '--quiet', origin, 'main');
    must(clones[pushes], 'pull', '--quiet', '--ff-only', origin, 'main');
  }
  const size = 'drawing' in got ? `${got.drawing.objects.length} objects` : '';
  console.log(`${problems.length ? 'NOT GOOD' : 'good'}  try ${round}: ${merges} merged ${pushes}; ${size}`);
  for (const problem of problems) {
    console.log(`          ${problem}`);
  }
  if (!merge.ok) {
    must(clones[merges], 'reset', '--quiet', '--hard', 'origin/main');
  }
  return problems.length === 0;
}
/* what spec 100 counts (SC-003): two clones that each add a stroke and a shape to one drawing, ten tries, each on
   what the try before left */
let drawings = 0;
console.log(
  `${TRIES} tries in which each adds a stroke and a shape to one Scribbles document, ` +
    `${union ? 'with' : 'WITHOUT'} merge=union for *.adp`,
);
for (let round = 1; round <= TRIES; round++) {
  if (drawingRound(round)) {
    drawings++;
  }
}
console.log(
  `${drawings} of ${TRIES} merges of a stroke and a shape each ended without a conflict, and the drawing holds all four.`,
);

/* A shape and a connection line that is on it (spec 100, FR-006 and SC-004; research R11): one person moves the shape
   and the other recolours the line. A line names the shape and the anchor point its end is on and is not written
   again when the shape moves, so the two changed different lines of the file: git merges them, and the drawing reads
   without an error, with the shape where it was moved to and the line in its colour, on the shape still. */
let tied = !union;
if (union) {
  const said = [];
  const LINE = 'line000001';
  const first = readDrawing(clones.one);
  const on = first.drawing.objects.find(object => object.type === 'shape');
  first.drawing.objects.push({
    id: LINE,
    type: 'line',
    order: first.drawing.objects.length + 1,
    route: 'curve',
    from: { object: on.id, anchor: 'right', x: on.x + on.width, y: on.y + on.height / 2 },
    to: { x: 600, y: 400 },
    end: 'arrow',
  });
  writeDrawing(clones.one, first);
  must(clones.one, 'add', '--all');
  must(clones.one, 'commit', '--quiet', '-m', 'A line from the first shape');
  must(clones.one, 'push', '--quiet', origin, 'main');
  must(clones.two, 'pull', '--quiet', '--ff-only', origin, 'main');
  const changes = {
    one: object => (object.id === on.id ? { ...object, x: on.x + 300, y: on.y + 40 } : object),
    two: object => (object.id === LINE ? { ...object, colour: 'red' } : object),
  };
  for (const who of ['one', 'two']) {
    const kept = readDrawing(clones[who]);
    kept.drawing.objects = kept.drawing.objects.map(changes[who]);
    writeDrawing(clones[who], kept);
    const changed = must(clones[who], 'diff', '--numstat').trim();
    if (!changed.startsWith('1\t1\t')) {
      said.push(`the change of ${who} is not one line of the file: ${changed}`);
    }
    must(clones[who], 'add', '--all');
    must(clones[who], 'commit', '--quiet', '-m', who === 'one' ? 'The shape, moved' : 'The line, recoloured');
  }
  must(clones.one, 'push', '--quiet', origin, 'main');
  must(clones.two, 'fetch', '--quiet', 'origin');
  const merge = git(clones.two, 'merge', '--no-edit', 'origin/main');
  const text = drawingText(clones.two);
  const got = disk.readScribbles(text);
  if (!merge.ok) {
    said.push('git ended the merge with a conflict');
  }
  if (disk.hasConflictMarkers(text)) {
    said.push('the file holds the markers of a conflict');
  }
  if ('error' in got) {
    said.push(`the merged drawing cannot be read: ${got.error}`);
  } else {
    const [shape, line] = [on.id, LINE].map(id => got.drawing.objects.find(object => object.id === id));
    if (shape?.x !== on.x + 300 || shape?.y !== on.y + 40) {
      said.push('the shape is not where it was moved to');
    }
    if (line?.colour !== 'red') {
      said.push('the line does not have its colour');
    }
    if (line?.from.object !== on.id || line?.from.anchor !== 'right') {
      said.push('the line is not on the shape');
    }
    const clean = disk.readScribbles(disk.writeScribbles(got.identity, got.drawing));
    if ('error' in clean || JSON.stringify(clean) !== JSON.stringify(got)) {
      said.push('written again, it reads as something else');
    }
  }
  if (!merge.ok) {
    must(clones.two, 'merge', '--abort');
    must(clones.two, 'reset', '--quiet', '--hard', 'origin/main');
  } else {
    must(clones.two, 'push', '--quiet', origin, 'main');
    must(clones.one, 'pull', '--quiet', '--ff-only', origin, 'main');
  }
  tied = said.length === 0;
  console.log(`${tied ? 'good' : 'NOT GOOD'}  a shape that is moved and a line on it that is recoloured`);
  for (const problem of said) {
    console.log(`          ${problem}`);
  }
}

/* Two people who each move the same object: no merge can say where it is. With merge=union git keeps both lines, and
   the drawing is an error that names the object and the two lines, for a person to take one out. */
let moved = !union;
if (union) {
  const said = [];
  for (const [who, x] of [
    ['one', 111],
    ['two', 222],
  ]) {
    const kept = readDrawing(clones[who]);
    kept.drawing.objects[0] = { ...kept.drawing.objects[0], x };
    writeDrawing(clones[who], kept);
    must(clones[who], 'add', '--all');
    must(clones[who], 'commit', '--quiet', '-m', `The first object, moved by ${who}`);
  }
  must(clones.one, 'push', '--quiet', origin, 'main');
  must(clones.two, 'fetch', '--quiet', 'origin');
  const merge = git(clones.two, 'merge', '--no-edit', 'origin/main');
  const text = drawingText(clones.two);
  const got = disk.readScribbles(text);
  if (!merge.ok) {
    said.push('git ended the merge with a conflict');
  }
  if (disk.hasConflictMarkers(text)) {
    said.push('the file holds the markers of a conflict');
  }
  const found =
    'error' in got
      ? /^The object "first00001" is there twice, on lines (\d+) and (\d+); take one of them out\.$/.exec(got.error)
      : null;
  if (!found) {
    said.push(`the drawing reads as: ${'error' in got ? got.error : 'a drawing, with one of the two moves lost'}`);
  } else {
    const lines = text.split('\n');
    const [a, b] = [lines[Number(found[1]) - 1], lines[Number(found[2]) - 1]];
    for (const x of [111, 222]) {
      if (![a, b].some(line => line.includes(`x: ${x},`))) {
        said.push(`neither line is the move to ${x}`);
      }
    }
    /* with one of the two taken out, it is a drawing again */
    const repaired = disk.readScribbles(lines.filter((_, at) => at !== Number(found[1]) - 1).join('\n'));
    if ('error' in repaired) {
      said.push(`with one line taken out it still cannot be read: ${repaired.error}`);
    } else if (repaired.drawing.objects[0].x !== 222 && repaired.drawing.objects[0].x !== 111) {
      said.push('with one line taken out the object is at neither place');
    }
  }
  moved = said.length === 0;
  console.log(`${moved ? 'good' : 'NOT GOOD'}  two moves of one object: ${'error' in got ? got.error : 'no error'}`);
  for (const problem of said) {
    console.log(`          ${problem}`);
  }
}
/* ---- a data folder (spec 101, the folder contract, section 8) ----------------------------------------------- */

/* Two administrators who each add a user to their clone of a data folder: each is a folder with its .adp and one line
   of users/.adp, and git merges them without a conflict. Then each changes another key of the same user's account,
   which is one line: git keeps both lines, and the file is an error that names both, for a person to take one out. */
let users = !union;
let accounts = !union;
if (union) {
  const USERS = 'adp/admin-users@0.0.1';
  const USER = 'adp/admin-user@0.0.1';
  /* both clones at what the other has, whatever the rounds before left */
  must(clones.two, 'add', '--all');
  git(clones.two, 'commit', '--quiet', '-m', 'What was left');
  must(clones.two, 'push', '--quiet', origin, 'main');
  must(clones.one, 'pull', '--quiet', '--no-edit', origin, 'main');
  write(clones.one, 'users', {
    header: [],
    id: disk.newShortGuid(),
    name: 'Users',
    kind: USERS,
    children: [],
    canvas: [],
  });
  must(clones.one, 'add', '--all');
  must(clones.one, 'commit', '--quiet', '-m', 'The users of a data folder');
  must(clones.one, 'push', '--quiet', origin, 'main');
  must(clones.two, 'pull', '--quiet', '--ff-only', origin, 'main');
  const addUser = (clone, who, at) => {
    const id = disk.newShortGuid();
    const folder = `${who}-${at}`;
    write(clone, `users/${folder}`, {
      header: [],
      id,
      name: `${who} ${at}`,
      kind: USER,
      account: { email: `${folder}@example.test`, state: 'active', created: '2026-12-05T10:00:00Z' },
      children: [],
      canvas: [],
    });
    const level = read(clone, 'users');
    level.children.push({ id, folder });
    write(clone, 'users', level);
    must(clone, 'add', '--all');
    must(clone, 'commit', '--quiet', '-m', `The user ${folder}`);
    return { id, folder };
  };
  let added = 0;
  const said = [];
  for (let at = 1; at <= TRIES; at++) {
    const made = [addUser(clones.one, 'one', at), addUser(clones.two, 'two', at)];
    must(clones.one, 'push', '--quiet', origin, 'main');
    must(clones.two, 'fetch', '--quiet', 'origin');
    const merge = git(clones.two, 'merge', '--no-edit', 'origin/main');
    const text = readFileSync(join(clones.two, 'users', '.adp'), 'utf8');
    const got = disk.readSettings(text);
    const problems = [];
    if (!merge.ok) {
      problems.push('git ended the merge with a conflict');
    }
    if (disk.hasConflictMarkers(text)) {
      problems.push('the file holds the markers of a conflict');
    }
    if ('error' in got) {
      problems.push(`users/.adp reads as: ${got.error}`);
    } else {
      for (const user of made) {
        if (!got.settings.children.some(entry => entry.id === user.id && entry.folder === user.folder)) {
          problems.push(`no user ${user.folder}`);
        }
      }
    }
    if (!merge.ok) {
      must(clones.two, 'merge', '--abort');
      must(clones.two, 'reset', '--quiet', '--hard', 'origin/main');
    } else {
      must(clones.two, 'push', '--quiet', origin, 'main');
      must(clones.one, 'pull', '--quiet', '--ff-only', origin, 'main');
    }
    if (!problems.length) {
      added++;
    }
    said.push(...problems.map(problem => `try ${at}: ${problem}`));
  }
  users = added === TRIES;
  console.log(
    `${users ? 'good' : 'NOT GOOD'}  ${added} of ${TRIES} tries in which each of two adds a user to a data folder`,
  );
  for (const problem of said) {
    console.log(`          ${problem}`);
  }

  const wrong = [];
  const changes = {
    one: account => ({ ...account, state: 'locked' }),
    two: account => ({ ...account, email: 'other@example.test' }),
  };
  for (const who of ['one', 'two']) {
    const user = read(clones[who], 'users/one-1');
    write(clones[who], 'users/one-1', { ...user, account: changes[who](user.account) });
    must(clones[who], 'add', '--all');
    must(clones[who], 'commit', '--quiet', '-m', `The account of one-1, changed by ${who}`);
  }
  must(clones.one, 'push', '--quiet', origin, 'main');
  must(clones.two, 'fetch', '--quiet', 'origin');
  const merge = git(clones.two, 'merge', '--no-edit', 'origin/main');
  const text = readFileSync(join(clones.two, 'users', 'one-1', '.adp'), 'utf8');
  const got = disk.readSettings(text);
  if (!merge.ok) {
    wrong.push('git ended the merge with a conflict');
  }
  if (disk.hasConflictMarkers(text)) {
    wrong.push('the file holds the markers of a conflict');
  }
  const found =
    'error' in got
      ? /^The account is there twice and differs, on lines (\d+) and (\d+); take one of them out\.$/.exec(got.error)
      : null;
  if (!found) {
    wrong.push(`the file reads as: ${'error' in got ? got.error : 'a user, with one of the two changes lost'}`);
  } else {
    const lines = text.split('\n');
    const both = [lines[Number(found[1]) - 1], lines[Number(found[2]) - 1]];
    if (!both.some(line => line.includes('state: locked'))) {
      wrong.push('neither line is the lock-out');
    }
    if (!both.some(line => line.includes('other@example.test'))) {
      wrong.push('neither line is the other email');
    }
    const repaired = disk.readSettings(lines.filter((_, at) => at !== Number(found[1]) - 1).join('\n'));
    if ('error' in repaired) {
      wrong.push(`with one line taken out it still cannot be read: ${repaired.error}`);
    }
  }
  accounts = wrong.length === 0;
  console.log(
    `${accounts ? 'good' : 'NOT GOOD'}  two changes of one account: ${'error' in got ? got.error : 'no error'}`,
  );
  for (const problem of wrong) {
    console.log(`          ${problem}`);
  }
}
if (keep) {
  console.log(`Kept: ${home}`);
} else {
  rmSync(home, { recursive: true, force: true });
}
process.exit(
  good === rounds &&
    tables === rounds &&
    both === TRIES &&
    same &&
    drawings === TRIES &&
    tied &&
    moved &&
    users &&
    accounts
    ? 0
    : 1,
);
