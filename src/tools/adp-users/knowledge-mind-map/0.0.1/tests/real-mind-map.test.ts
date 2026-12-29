/* A mind map on real files (spec 097): served with its own tool, read as it reads it and written as its lines, a file
   it cannot read is an error in its own words, a new one gets a file, and a large one is written and read within its
   limits. */
// tag: timing
// tag: real git
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Writable } from '../../../../../core/storage';
import type { MindMapDocument, MindNode } from '../document';
import { userTools } from '../../../../../core/loader/set';
import { realOpened as opened, realUntil as until, refused } from '../../../../../../test/support/for-tools';
import { present } from '../../../../../core/platform/present';

/* what a new item of each kind of the user portal starts with */
const STARTERS = userTools().starters;

/* of the Smart Charging Strategy example */
const MIND = 'explore/charging-options.mm';
test('a mind map is served with its own tool on a real file, read as that reads it and written as its lines', async () => {
  const { storage, project, item, doc, onDisk, changed } = await opened('smart-charging-strategy');
  const mind = await item(MIND);
  assert.equal(storage.catalogue.kind(mind.kind).tool, 'knowledge-mind-map');
  const shown = await doc<MindMapDocument>(mind);
  assert.equal(shown.root.text, 'Smart charging');
  assert.deepEqual(
    shown.root.children?.map(branch => branch.text),
    ['Shift the load', 'Use the cars', 'Add capacity', 'Understand the problem', 'Who has to agree', 'What we decided'],
  );
  assert.equal(project.content.text(mind), await onDisk(MIND));
  /* a branch that is renamed is one line of the file, and a branch that is added is its own lines */
  present(
    present(shown.root.children, 'shown.root.children')[0],
    "present(shown.root.children, 'shown.root.children')[0]",
  ).text = 'Move the load';
  await project.content.write(mind, structuredClone(shown));
  assert.deepEqual(changed(MIND), ['-        "text": "Shift the load",', '+        "text": "Move the load",']);
  present(shown.root.children, 'shown.root.children').push({ text: 'Ask the drivers' });
  await project.content.write(mind, structuredClone(shown));
  const lines = changed(MIND);
  assert.ok(lines.includes('+        "text": "Ask the drivers"'), lines.join('\n'));
  /* the line of the name, and the lines of the new branch with the comma that now ends the branch before it */
  assert.ok(lines.length <= 7, lines.join('\n'));
  for (let times = 0; times < 2; times++) {
    await project.history.undo();
  }
  assert.deepEqual(changed(MIND), []);
});

test('a file that is empty, that is not JSON, and that is JSON its tool does not read is each an error in its own words, for a mind map', async () => {
  for (const [example, path, wrong, fault] of [
    ['smart-charging-strategy', MIND, '{ "root": { "children": [] } }', 'root.text is missing'],
  ] as const) {
    const { project, item, doc, onDisk, typed } = await opened(example);
    const of = await item(path);
    const shown = await doc<object>(of);
    const was = await onDisk(path);
    const errors = () => project.status.problems.filter(problem => problem.paths.includes(path));
    for (const [text, says] of [
      ['', 'It is empty.'],
      [' \n', 'It is empty.'],
      [was.slice(0, 40), 'It is not JSON: '],
      [wrong, `It is not what its tool reads: ${fault}.`],
    ] as const) {
      await typed(path, text);
      const told = `${path} cannot be read by its tool. ${says}`;
      await until(
        `The error "${says}" of ${path}`,
        () => errors().length === 1 && present(errors()[0], 'errors()[0]').message.startsWith(told),
      );
      assert.deepEqual(
        [present(errors()[0], 'errors()[0]').disables, present(errors()[0], 'errors()[0]').action],
        [true, { label: 'Open as Text', path }],
      );
      /* its tool does not write over it, whatever it holds */
      await until(`The text of ${path}`, () => project.content.text(of) === text);
      assert.equal((await refused(project.content.write(of, shown))).code, 'disabled', `${path}: ${says}`);
      assert.equal(await onDisk(path), text);
      /* and once it is what its tool reads again, the error is gone and the document is there */
      await typed(path, was);
      await until(`The error of ${path} to be gone`, () => errors().length === 0);
      await until(`The document of ${path} again`, () => project.content.text(of) === was);
    }
  }
});

/* a file as it is laid out, without the ids of the nodes of a mind map, which each new one gets anew at random */
const idless = (text: string): string => text.replace(/^ *"id": "[0-9a-z]{25}",\n/gm, '');

test('a new mind map gets a file with what the online version gives a new one, which its tool reads', async () => {
  /* a document as a tool writes it to a real file */
  const laidOut = (document: unknown): string => JSON.stringify(document, null, 2) + '\n';
  for (const [example, level, kind, ending] of [
    ['smart-charging-strategy', 'explore', 'knowledge-mind-map', '.mm'],
  ] as const) {
    const { clone, project, item, doc, onDisk } = await opened(example);
    const into = await item(level);
    const { item: added } = await project.solution.add(into, kind);
    const file = clone
      .git('status', '--porcelain', '--untracked-files=all')
      .split('\n')
      .filter(line => line.startsWith('?? '))
      .map(line => line.slice(3));
    assert.equal(file.length, 1, `${kind}: ${file.join()}`);
    assert.ok(
      present(file[0], 'file[0]').startsWith(`${level}/`) && present(file[0], 'file[0]').endsWith(ending),
      file[0],
    );
    /* the file holds the starter of its kind, laid out as a tool writes it, and the level names it in one line */
    assert.equal(
      idless(await onDisk(present(file[0], 'file[0]'))),
      idless(laidOut(present(STARTERS[kind], 'STARTERS[kind]').newExampleFile(added.name))),
    );
    const entry = (await onDisk(`${level}/.adp`)).split('\n').filter(line => line.includes(`id: ${added.id},`));
    assert.equal(entry.length, 1);
    assert.match(
      present(entry[0], 'entry[0]'),
      new RegExp(
        `file: ${present(file[0], 'file[0]')
          .slice(level.length + 1)
          .replace('.', '\\.')}, name: "${added.name}"`,
      ),
    );
    /* its tool reads it, and it is no error */
    assert.deepEqual(
      JSON.parse(idless(JSON.stringify(await doc<object>(added), null, 2))),
      JSON.parse(idless(JSON.stringify(present(STARTERS[kind], 'STARTERS[kind]').newExampleFile(added.name), null, 2))),
    );
    assert.deepEqual(
      project.status.problems.filter(problem => problem.paths.includes(present(file[0], 'file[0]'))),
      [],
    );
  }
});

/* a mind map of three thousand branches: thirty under its topic, nine under each of those, and ten under each of
   those */
function largeMind(): MindMapDocument {
  const under = (name: string, count: number, each?: (name: string) => MindNode[]): MindNode[] =>
    Array.from({ length: count }, (_, at) => {
      const text = `${name}${at + 1}`;
      return each ? { text, children: each(`${text}.`) } : { text };
    });
  return {
    root: {
      text: 'Three thousand branches',
      children: under('Branch ', 30, a => under(a, 9, b => under(b, 10))),
    },
  };
}
const branches = (node: MindNode): number =>
  (node.children ?? []).reduce((count, child) => count + 1 + branches(child), 0);

test('a mind map of three thousand branches in a real folder is written, read and changed, each within its limit, a changed branch is its line of the file, and a call that reads the hierarchy is answered meanwhile (spec 097, FR-007)', async t => {
  const { clone, project, item, doc, onDisk, second } = await opened('smart-charging-strategy');
  const mind = await item(MIND);
  await doc<MindMapDocument>(mind);
  const large = largeMind();
  assert.equal(branches(large.root), 3000);
  /* how long something takes, from now until it is there */
  const timed = async <T>(what: Promise<T>): Promise<[T, number]> => {
    const started = performance.now();
    return [await what, performance.now() - started];
  };
  /* written whole, as a map that is pasted is, while the window reads the hierarchy as well */
  const [[, written], [links, first]] = await Promise.all([
    timed(project.content.write(mind, structuredClone(large))),
    timed(project.solution.find({ links: true })),
  ]);
  const whole = await onDisk(MIND);
  assert.equal(whole.split('\n').filter(line => line.includes('"text": "Branch ')).length, 3000);
  /* read by a window that did not have it, which reads the hierarchy as well */
  const other = await second();
  const theirs = await other.item(MIND);
  const [[shown, read], [all, next]] = await Promise.all([
    timed(other.doc<MindMapDocument>(theirs)),
    timed(other.project.solution.find({})),
  ]);
  assert.equal(branches(shown.root), 3000);
  assert.ok(all.some(found => found.id === mind.id) && links.every(found => found.id !== mind.id));
  /* a branch is renamed twenty times, each another one: the whole document is handed to the storage, and the file
     has one other line */
  const STEPS = 20;
  const took: number[] = [];
  let last = 0;
  let before = whole.split('\n');
  for (let at = 0; at < STEPS; at++) {
    const now = structuredClone(project.content.doc<MindMapDocument>(mind)) as Writable<MindMapDocument>;
    present(
      present(
        present(
          present(
            present(
              present(now.root.children, 'now.root.children')[at],
              "present(now.root.children, 'now.root.children')[at]",
            ).children,
            "present(present(now.root.children, 'now.root.children')[a...",
          )[at % 9],
          "present(present(present(now.root.children, 'now.root.chil...",
        ).children,
        "present(present(present(present(now.root.children, 'now.r...",
      )[at % 10],
      'present(present(present(present(present(now.root.children...',
    ).text = `Renamed ${at + 1}`;
    if (at) {
      took.push((await timed(project.content.write(mind, now)))[1]);
    } else {
      const [[, change], [, meanwhile]] = await Promise.all([
        timed(project.content.write(mind, now)),
        timed(project.solution.find({ kinds: [mind.kind] })),
      ]);
      took.push(change);
      last = meanwhile;
    }
    const after = (await onDisk(MIND)).split('\n');
    assert.equal(after.length, before.length);
    const other = after.filter((line, row) => line !== before[row]);
    assert.deepEqual(other, [
      `${present(/^ */.exec(other[0] ?? ''), "/^ */.exec(other[0] ?? '')")[0]}"text": "Renamed ${at + 1}"`,
    ]);
    before = after;
  }
  assert.equal(clone.git('status', '--porcelain'), ` M ${MIND}\n`);
  const sorted = [...took].sort((a, b) => a - b);
  const [median, slowest] = [
    present(sorted[STEPS / 2], 'sorted[STEPS / 2]'),
    present(sorted[STEPS - 1], 'sorted[STEPS - 1]'),
  ];
  const asked = Math.max(first, next, last);
  t.diagnostic(
    `a mind map of 3000 branches, ${Math.round(whole.length / 1024)} kB, in a real folder: written whole in ${written.toFixed(0)} ms; read by a second window in ${read.toFixed(0)} ms; one renamed branch written in ${median.toFixed(0)} ms (the slowest of ${STEPS}: ${slowest.toFixed(0)} ms); a call that reads the hierarchy meanwhile answered in ${asked.toFixed(0)} ms at the most`,
  );
  /* the second of FR-007 is from the change until the file holds it; the limits leave room for a machine that is
     slower than the one this was measured on */
  assert.ok(median < 500, `One renamed branch took ${median.toFixed(0)} ms.`);
  assert.ok(slowest < 1000, `The slowest renamed branch took ${slowest.toFixed(0)} ms.`);
  assert.ok(written < 2000 && read < 2000, `Written whole in ${written.toFixed(0)} ms, read in ${read.toFixed(0)} ms.`);
  assert.ok(asked < 1000, `A call that reads the hierarchy took ${asked.toFixed(0)} ms.`);
  /* Undo takes the last change back */
  await project.history.undo();
  assert.ok((await onDisk(MIND)).includes(`"text": "Renamed ${STEPS - 1}"`));
  assert.ok(!(await onDisk(MIND)).includes(`"text": "Renamed ${STEPS}"`));
});
