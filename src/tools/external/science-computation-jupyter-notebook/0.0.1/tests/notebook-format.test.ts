/* A notebook read with the places of its JSON, and changed by splices (etalii.adp spec 123, FR-012, SC-001): every
   notebook of the corpus and of the examples comes back byte for byte when it is written without a change, and every
   change leaves the rest of the text as it was and the notebook as nbformat would write it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseJson, plainOf } from '../format/json';
import { readNotebook } from '../format/model';
import { applied, dumped, layoutOf } from '../format/write';
import {
  addCell,
  clearOutputs,
  mergeCells,
  moveCells,
  removeCells,
  setHidden,
  setNotebookMetadata,
  setRun,
  setSource,
  setTags,
  setType,
  splitCell,
} from '../format/edit';
import { givenIds, upgraded } from '../format/upgrade';
import { findingsOf } from '../format/validate';
import { nth, present } from '../../../../../core/platform/present';

const TESTS = join(process.cwd(), 'src/tools/external/science-computation-jupyter-notebook/0.0.1/tests');
const corpus = (): Array<{ name: string; text: string }> =>
  readdirSync(join(TESTS, 'corpus'))
    .filter(source => !source.includes('.'))
    .flatMap(source =>
      readdirSync(join(TESTS, 'corpus', source))
        .filter(name => name.endsWith('.ipynb'))
        .map(name => ({ name: `${source}/${name}`, text: readFileSync(join(TESTS, 'corpus', source, name), 'utf8') })),
    );
const VALID = readFileSync(join(TESTS, 'invalid/valid.ipynb'), 'utf8');
/* what Python's json.dumps(nb, indent=1, sort_keys=True, ensure_ascii=False) gives, as nbformat writes */
const nbformatWrites = (value: unknown): string => `${dumped(value, { eol: '\n', step: ' ' })}\n`;

test('the reader agrees with JSON.parse on every notebook of the corpus, and writing without a change is byte for byte', () => {
  const all = corpus();
  assert.ok(all.length >= 50, `${all.length} notebooks`);
  for (const { name, text } of all) {
    const parsed = parseJson(text);
    assert.equal(parsed.fault, undefined, name);
    assert.deepEqual(plainOf(present(parsed.root, 'parsed.root')), JSON.parse(text), name);
    assert.equal(applied(text, []), text, name);
  }
});

test('a text that is no JSON says where it stops being so', () => {
  const parsed = parseJson('{\n "cells": [\n  {"cell_type": "code",\n ]\n}\n');
  assert.ok(parsed.fault);
  assert.equal(parsed.fault.at, 39); // the ] where a member's name was due, as Python's json says (char 39)
});

test('new values are written as nbformat writes them', () => {
  assert.equal(nbformatWrites(JSON.parse(VALID)), VALID);
  assert.equal(nbformatWrites({ b: [], a: {}, c: 'é\n"' }), '{\n "a": {},\n "b": [],\n "c": "é\\n\\""\n}\n');
});

/* each change compared with the notebook nbformat would write after the same change */
interface Notebook {
  nbformat_minor: number;
  metadata: Record<string, unknown>;
  cells: Array<{
    cell_type: string;
    id?: string;
    source: string[];
    metadata: Record<string, unknown>;
    outputs?: unknown[];
    execution_count?: number | null;
  }>;
}
const changed = (change: (nb: Notebook) => void): string => {
  const nb = JSON.parse(VALID) as Notebook;
  change(nb);
  return nbformatWrites(nb);
};

test('a cell is added, its source, type, tags and hidden flags set, as nbformat would write them', () => {
  const added = addCell(VALID, 1, 'code', 'x = 1\ny = 2');
  const cells = readNotebook(added.text).cells;
  assert.equal(present(cells[1], 'cells[1]').id, added.id);
  assert.equal(
    added.text,
    changed(nb =>
      nb.cells.splice(1, 0, {
        cell_type: 'code',
        execution_count: null,
        id: added.id,
        metadata: {},
        outputs: [],
        source: ['x = 1\n', 'y = 2'],
      }),
    ),
  );
  assert.equal(
    setSource(VALID, 0, 'Hello\nworld\n'),
    changed(nb => (nth(nb.cells, 0).source = ['Hello\n', 'world\n'])),
  );
  assert.equal(
    setTags(VALID, 0, ['a', 'b']),
    changed(nb => (nth(nb.cells, 0).metadata.tags = ['a', 'b'])),
  );
  assert.equal(
    setTags(VALID, 1, []),
    changed(nb => delete nth(nb.cells, 1).metadata.tags),
  );
  assert.equal(
    setHidden(VALID, 1, 'source', true),
    changed(nb => (nth(nb.cells, 1).metadata.jupyter = { source_hidden: true })),
  );
  assert.equal(setHidden(setHidden(VALID, 1, 'source', true), 1, 'source', false), VALID);
  assert.equal(
    setType(VALID, 0, 'code'),
    changed(nb => Object.assign(nth(nb.cells, 0), { cell_type: 'code', execution_count: null, outputs: [] })),
  );
  assert.equal(
    setType(VALID, 1, 'markdown'),
    changed(nb => {
      nth(nb.cells, 1).cell_type = 'markdown';
      delete nth(nb.cells, 1).outputs;
      delete nth(nb.cells, 1).execution_count;
    }),
  );
  assert.equal(
    setNotebookMetadata(VALID, ['title'], 'Load'),
    changed(nb => (nb.metadata.title = 'Load')),
  );
});

test('cells are moved, split, merged and taken away; outputs cleared and set by a run', () => {
  assert.equal(
    moveCells(VALID, [2], 0),
    changed(nb => nb.cells.unshift(...nb.cells.splice(-1))),
  );
  assert.equal(
    moveCells(VALID, [0], 3),
    changed(nb => nb.cells.push(...nb.cells.splice(0, 1))),
  );
  assert.equal(
    moveCells(VALID, [0, 1], 3),
    changed(nb => nb.cells.push(...nb.cells.splice(0, 2))),
  );
  assert.equal(
    removeCells(VALID, [0, 2]),
    changed(nb => {
      nb.cells.splice(2, 1);
      nb.cells.splice(0, 1);
    }),
  );
  assert.equal(
    removeCells(removeCells(removeCells(VALID, [0]), [0]), [0]),
    changed(nb => (nb.cells = [])),
  );
  const split = splitCell(VALID, 1, 2);
  assert.equal(
    split.text,
    changed(nb => {
      nth(nb.cells, 1).source = ["print('hello')"];
      nb.cells.splice(2, 0, {
        cell_type: 'code',
        execution_count: null,
        id: split.id,
        metadata: {},
        outputs: [],
        source: ['1 + 1'],
      });
    }),
  );
  assert.equal(
    mergeCells(VALID, [0, 1]),
    changed(nb => {
      nth(nb.cells, 0).source = ['# Load\n', 'Some $x^2$ text.\n', "print('hello')\n", '1 + 1'];
      nb.cells.splice(1, 1);
    }),
  );
  assert.equal(
    clearOutputs(VALID),
    changed(nb => Object.assign(nth(nb.cells, 1), { outputs: [], execution_count: null })),
  );
  const output = { name: 'stdout', output_type: 'stream', text: ['3\n'] };
  assert.equal(
    setRun(VALID, 1, [output], 7),
    changed(nb => Object.assign(nth(nb.cells, 1), { outputs: [output], execution_count: 7 })),
  );
  for (const text of [split.text, mergeCells(VALID, [1, 2]), setRun(VALID, 1, [], null)]) {
    assert.deepEqual(findingsOf(text), []);
  }
});

test('a change keeps the layout of a notebook another program wrote: its indent, its line endings and its own order', () => {
  const two = JSON.stringify(JSON.parse(VALID), null, 2).replace(/\n/g, '\r\n') + '\r\n';
  const done = setSource(two, 0, 'One\nTwo');
  assert.ok(!/[^\r]\n/.test(done), 'no bare line feed');
  assert.equal(layoutOf(done).step, '  ');
  assert.deepEqual(nth((JSON.parse(done) as Notebook).cells, 0).source, ['One\n', 'Two']);
  const added = addCell(two, 3, 'markdown', 'End').text;
  assert.ok(added.includes('\r\n    {\r\n      "cell_type": "markdown",'), added.slice(-300));
});

test('every notebook of the corpus can be changed, and stays as nbformat reads it', () => {
  for (const { name, text } of corpus()) {
    const notebook = readNotebook(text);
    if (notebook.major !== 4 || notebook.fault || !notebook.cellList) {
      continue;
    }
    const added = addCell(text, 0, 'markdown', '# Added').text;
    const back = JSON.parse(added) as Notebook;
    assert.equal(back.cells.length, notebook.cells.length + 1, name);
    const removed = removeCells(added, [0]);
    assert.deepEqual(JSON.parse(removed), JSON.parse(text), name);
  }
});

test('ids are given and renewed, and an older notebook upgraded to 4.5', () => {
  const without = changed(nb => delete nth(nb.cells, 0).id);
  const given = givenIds(without);
  assert.match(
    present(
      present(readNotebook(given).cells[0], 'readNotebook(given).cells[0]').id,
      "present(readNotebook(given).cells[0], 'readNotebook(given...",
    ),
    /^[0-9a-z]{25}$/,
  );
  assert.deepEqual(findingsOf(given), []);
  const four = changed(nb => {
    nb.nbformat_minor = 4;
    for (const cell of nb.cells) {
      delete cell.id;
    }
  });
  const up = upgraded(four);
  assert.equal(readNotebook(up).minor, 5);
  assert.deepEqual(findingsOf(up), []);
  const three = readFileSync(join(TESTS, 'corpus/nbformat/test3.ipynb'), 'utf8');
  const fromThree = upgraded(three);
  assert.deepEqual(findingsOf(fromThree), []);
  assert.ok(readNotebook(fromThree).cells.length > 5);
});
