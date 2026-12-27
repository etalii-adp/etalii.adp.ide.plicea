/* What the agent does with the metadata, the version and the ids of a notebook (service/agent/agent.ts): a field is set
   from a value of its own type and taken away without one, and an older notebook is brought to nbformat 4.5. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agent } from '../service/agent/agent';
import { readNotebook } from '../format/model';
import { leading, nth, present } from '../../../../../core/platform/present';

const run = (doc: string, name: string, args: Record<string, unknown> = {}): string => {
  const one = present(
    agent.functions.find(fn => fn.name === name),
    name,
  );
  return present(one.run(doc, args).document, name);
};
const OLDER = JSON.stringify(
  {
    cells: [
      { cell_type: 'markdown', metadata: { tags: ['intro'] }, source: ['# Load'] },
      { cell_type: 'code', execution_count: null, metadata: {}, outputs: [], source: ['1 + 1'] },
    ],
    metadata: { title: 'Load' },
    nbformat: 4,
    nbformat_minor: 2,
  },
  null,
  1,
);

test('a field of a cell or of the notebook is set by its type, and taken away without a value', () => {
  let doc = run(OLDER, 'set_metadata_field', { cell: '#1', field: ['slideshow', 'slide_type'], text: 'slide' });
  doc = run(doc, 'set_metadata_field', { cell: '#1', field: ['editable'], flag: false });
  assert.deepEqual(nth(readNotebook(doc).cells, 0).metadata, {
    tags: ['intro'],
    slideshow: { slide_type: 'slide' },
    editable: false,
  });
  doc = run(doc, 'set_metadata_field', { cell: '#1', field: ['slideshow'] });
  doc = run(doc, 'set_metadata_field', { field: ['revision'], number: 3 });
  assert.deepEqual(nth(readNotebook(doc).cells, 0).metadata, { tags: ['intro'], editable: false });
  assert.equal(readNotebook(doc).metadata.revision, 3);
  assert.throws(() => run(doc, 'set_metadata_field', { cell: '#1', field: ['tags'], text: 'a' }), /change_cell/);
  assert.throws(() => run(doc, 'set_metadata_field', { field: ['title'], text: 'a' }), /set_metadata/);
  assert.throws(() => run(doc, 'set_metadata_field', { field: ['a'], text: 'a', number: 1 }), /Give one value/);
});

test('an older notebook is upgraded, and cells that share an id are given their own', () => {
  const doc = run(OLDER, 'upgrade_notebook');
  const read = readNotebook(doc);
  assert.equal(read.minor, 5);
  assert.ok(read.cells.every(cell => cell.id));
  assert.throws(() => run(doc, 'upgrade_notebook'), /4\.5 already/);
  assert.throws(() => run(doc, 'give_cell_ids'), /already/);
  const [first, second] = leading(
    read.cells.map(cell => present(cell.id, 'id')),
    2,
  );
  const own = readNotebook(run(doc.replace(second, first), 'give_cell_ids')).cells.map(cell => cell.id);
  assert.equal(own[0], first);
  assert.notEqual(own[1], first);
});
