/* The three text modes of a mind map's nodes (compact, expanded, multiline), its own and the map's, and its notes, as a
   canvas has them: how they are kept, drawn, checked, offered to the agent and shared. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MindMapDocument } from '../document';
import {
  addNote,
  changeNote,
  mapMode,
  modeOf,
  NOTE_SIZE,
  nodeAt,
  noteOf,
  removeNote,
  setMapMode,
  setMode,
} from '../format/operations';
import { sizeOf } from '../client/sizes';
import { laidOut } from '../client/laid-out';
import { agent } from '../service/agent/agent';
import { checks } from '../service/checks/checks';
import { lineOfNode, MIND_LINES, nodeOfLine, treeOf } from '../service/collaborate/nodes';
import { nodesOf } from '../service/collaborate/nodes-of';
import { userTools } from '../../../../../core/loader/set';
import { leading, nth, present } from '../../../../../core/platform/present';

const READS = userTools().reads;
const LONG = 'A branch that says a great deal more than a compact node has room for on its one line';

const map = (): MindMapDocument => ({
  root: {
    id: 'topic',
    text: 'Topic',
    children: [
      { id: 'a', text: 'A' },
      { id: 'long', text: LONG },
      { id: 'b', text: 'B' },
    ],
  },
});
const run = (doc: MindMapDocument, name: string, args: Record<string, unknown>) => {
  const one = agent.functions.find(fn => fn.name === name);
  assert.ok(one, name);
  return one.run(doc, args);
};

test('a node shows in its own text mode, or in the map’s, which is compact where none is set', () => {
  const doc = map();
  assert.equal(mapMode(doc), 'compact');
  assert.equal(modeOf(doc, 'r.1'), 'compact');
  setMapMode(doc, 'multiline');
  assert.equal(doc.mode, 'multiline');
  assert.equal(modeOf(doc, 'r.1'), 'multiline');
  setMode(doc, 'r.1', 'expanded');
  assert.equal(modeOf(doc, 'r.1'), 'expanded');
  assert.equal(modeOf(doc, 'r.0'), 'multiline');
  setMode(doc, 'r.1', undefined);
  assert.equal(present(nodeAt(doc, 'r.1'), "nodeAt(doc, 'r.1')").mode, undefined);
  setMapMode(doc, 'compact');
  assert.equal(doc.mode, undefined, 'compact is kept as no mode at all');
});

test('compact cuts a long text short on one line, expanded is as wide as it, multiline wraps it and grows tall', () => {
  const compact = sizeOf(LONG, 'compact');
  const expanded = sizeOf(LONG, 'expanded');
  const multiline = sizeOf(LONG, 'multiline');
  assert.equal(compact.width, 260);
  assert.equal(compact.height, 28);
  assert.ok(expanded.width > 500, `expanded is ${expanded.width} wide`);
  assert.equal(expanded.height, 28);
  assert.ok(multiline.width <= 260);
  assert.ok(multiline.height > 28 * 2, `multiline is ${multiline.height} high`);
  /* a short text is the same in every mode, and a line break makes a line of its own in multiline only */
  assert.deepEqual(sizeOf('Short', 'expanded'), sizeOf('Short', 'compact'));
  assert.equal(sizeOf('One\nTwo', 'compact').height, 28);
  assert.ok(sizeOf('One\nTwo', 'multiline').height > 28);
});

test('the layout makes room for a node of several lines, and its siblings keep clear of it', () => {
  const doc = map();
  setMode(doc, 'r.1', 'multiline');
  const { nodes } = laidOut(doc);
  const long = present(
    nodes.find(one => one.path === 'r.1'),
    "nodes.find(one => one.path === 'r.1')",
  );
  const before = present(
    nodes.find(one => one.path === 'r.0'),
    "nodes.find(one => one.path === 'r.0')",
  );
  assert.equal(long.mode, 'multiline');
  assert.ok(long.height > 28);
  /* r.0 and r.1 are the right side's, above each other */
  assert.ok(before.y + before.height <= long.y, 'the branch above ends before the tall one starts');
  setMapMode(doc, 'expanded');
  setMode(doc, 'r.1', undefined);
  assert.ok(
    present(
      laidOut(doc).nodes.find(one => one.path === 'r.1'),
      "laidOut(doc).nodes.find(one => one.path === 'r.1')",
    ).width > 500,
  );
});

test('a note is added, changed, kept within a note’s sizes and taken away, and is no node', () => {
  const doc = map();
  const at = new Date('2026-12-17T09:00:00Z');
  const id = addNote(doc, { x: 120.4, y: -200.6 }, { text: 'Hello', author: 'Peter', addedAt: at });
  const note = present(noteOf(doc, id), 'noteOf(doc, id)');
  assert.deepEqual(
    { ...note, id: '' },
    {
      id: '',
      text: 'Hello',
      colour: 'yellow',
      x: 120,
      y: -201,
      ...NOTE_SIZE.fresh,
      author: 'Peter',
      addedAt: at.toISOString(),
    },
  );
  assert.equal(nodeAt(doc, `n:${id}`), undefined, 'a marked note names no node');
  changeNote(doc, id, { text: 'One\r\nTwo', colour: 'blue', width: 5, height: 5000 });
  assert.equal(present(noteOf(doc, id), 'noteOf(doc, id)').text, 'One\nTwo');
  assert.equal(present(noteOf(doc, id), 'noteOf(doc, id)').colour, 'blue');
  assert.equal(present(noteOf(doc, id), 'noteOf(doc, id)').width, NOTE_SIZE.least.width);
  assert.equal(present(noteOf(doc, id), 'noteOf(doc, id)').height, NOTE_SIZE.most);
  removeNote(doc, id);
  assert.equal(doc.notes, undefined);
});

test('a note is placed from the middle of the central topic, and one above the map makes the plane taller', () => {
  const doc = map();
  const plain = laidOut(doc);
  addNote(doc, { x: 0, y: -400 }, {});
  const laid = laidOut(doc);
  const root = nth(laid.nodes, 0);
  const [note] = leading(laid.notes, 1);
  assert.equal(note.x - laid.origin.x, 0);
  assert.equal(note.y - laid.origin.y, -400);
  assert.equal(laid.origin.x, root.x + root.width / 2);
  assert.equal(laid.origin.y, root.y + root.height / 2);
  assert.ok(note.y >= 0);
  assert.ok(laid.height > plain.height + 300);
});

test('a map with modes and notes is read; a mode or a note the tool cannot read is refused', () => {
  const doc = map();
  doc.mode = 'expanded';
  nth(present(doc.root.children, 'doc.root.children'), 0).mode = 'multiline';
  addNote(doc, { x: 1, y: 2 }, { text: 'x' });
  assert.equal(present(READS['knowledge-mind-map'], "READS['knowledge-mind-map']")(doc), undefined);
  assert.match(
    String(present(READS['knowledge-mind-map'], "READS['knowledge-mind-map']")({ ...doc, mode: 'tiny' })),
    /mode/,
  );
  assert.match(
    String(
      present(READS['knowledge-mind-map'], "READS['knowledge-mind-map']")({ ...doc, notes: [{ id: 'n', text: 'x' }] }),
    ),
    /notes\[0\]\.colour/,
  );
});

test('the checks say what is wrong with a mode or a note, and an id a node and a note both carry', async () => {
  const doc = map() as Record<string, unknown> & MindMapDocument;
  nth(present(doc.root.children, 'doc.root.children'), 0).mode = 'big' as never;
  doc.notes = [
    { id: 'a', text: '', colour: 'pink', x: 0, y: 0, width: 50, height: 100 },
    { id: 'n2', text: '', colour: 'green', x: 0, y: 0, width: 200, height: 100, addedAt: 'yesterday' },
  ];
  const said = (await checks({ text: JSON.stringify(doc), document: doc })).join('\n');
  assert.match(said, /root\.children\[0\]\.mode is not "compact" or "expanded" or "multiline"/);
  assert.match(said, /notes\[0\]\.colour/);
  assert.match(said, /notes\[0\]\.width/);
  assert.match(said, /notes\[1\]\.addedAt/);
  assert.match(said, /the id "a" is carried by 2 nodes and notes/);
});

test('the agent sets the text modes, and adds, changes and takes away notes', () => {
  let doc = map();
  doc = present(
    run(doc, 'set_map_text_mode', { mode: 'multiline' }).document,
    "run(doc, 'set_map_text_mode', { mode: 'multiline' }).docu...",
  );
  assert.equal(doc.mode, 'multiline');
  doc = present(
    run(doc, 'change_node', { node: 'long', mode: 'expanded' }).document,
    "run(doc, 'change_node', { node: 'long', mode: 'expanded' ...",
  );
  assert.equal(present(nodeAt(doc, 'r.1'), "nodeAt(doc, 'r.1')").mode, 'expanded');
  doc = present(
    run(doc, 'add_node', { parent: 'topic', text: 'C', mode: 'compact' }).document,
    "run(doc, 'add_node', { parent: 'topic', text: 'C', mode: ...",
  );
  assert.equal(present(nodeAt(doc, 'r.3'), "nodeAt(doc, 'r.3')").mode, 'compact');
  doc = present(
    run(doc, 'change_node', { node: 'long', mode: '' }).document,
    "run(doc, 'change_node', { node: 'long', mode: '' }).document",
  );
  assert.equal(present(nodeAt(doc, 'r.1'), "nodeAt(doc, 'r.1')").mode, undefined);
  assert.throws(() => run(doc, 'change_node', { node: 'long', mode: 'tiny' }), /mode is one of/);
  assert.throws(() => run(doc, 'set_map_text_mode', { mode: '' }), /mode is one of/);

  const added = run(doc, 'add_note', { text: '- [ ] Ask', colour: 'green', x: 10, y: -300 });
  doc = present(added.document, 'added.document');
  const [note] = leading(present(doc.notes, 'doc.notes'), 1);
  assert.equal(note.text, '- [ ] Ask');
  assert.equal(note.author, 'Agent');
  assert.match(added.said, new RegExp(`id ${note.id}`));
  assert.match(agent.describe(doc), /Text mode of the map: multiline/);
  assert.match(agent.describe(doc), new RegExp(`- id ${note.id}, green, at 10, -300`));
  doc = present(
    run(doc, 'change_note', { note: note.id, text: '- [x] Ask', width: 300 }).document,
    "run(doc, 'change_note', { note: note.id, text: '- [x] Ask...",
  );
  assert.equal(nth(present(doc.notes, 'doc.notes'), 0).text, '- [x] Ask');
  assert.equal(nth(present(doc.notes, 'doc.notes'), 0).width, 300);
  assert.throws(() => run(doc, 'change_note', { note: note.id }), /Say what to change/);
  assert.throws(() => run(doc, 'change_note', { note: note.id, colour: 'pink' }), /colour is one of/);
  assert.throws(() => run(doc, 'change_note', { note: note.id, width: 20 }), /width is from/);
  assert.throws(() => run(doc, 'remove_note', { note: 'nope' }), /No note has the id "nope"/);
  doc = present(
    run(doc, 'remove_note', { note: note.id }).document,
    "run(doc, 'remove_note', { note: note.id }).document",
  );
  assert.equal(doc.notes, undefined);
});

test('a map is shared with its modes and notes, each note an object of its own, and comes back the same', () => {
  const doc = map();
  doc.mode = 'expanded';
  nth(present(doc.root.children, 'doc.root.children'), 2).mode = 'multiline';
  const first = addNote(doc, { x: 5, y: 6 }, { text: 'First', addedAt: new Date('2026-12-17T09:00:00Z') });
  addNote(doc, { x: 7, y: 8 }, { text: 'Second', author: 'P', addedAt: new Date('2026-12-17T10:00:00Z') });
  const shared = nodesOf(doc);
  const lines = shared.objects.map(lineOfNode);
  assert.equal(lines.length, 4 + 2 + 1);
  for (const line of lines) {
    assert.deepEqual(nodeOfLine(line), JSON.parse(line), line);
  }
  assert.deepEqual(treeOf(present(MIND_LINES.settled, 'MIND_LINES.settled')(shared)), doc);
  /* a note that another moved at the same time is its own object, which the nodes do not disturb */
  const moved = shared.objects.map(object =>
    object.id === first ? { ...object, x: 500 } : object.id === 'b' ? { ...object, text: 'Bee' } : object,
  );
  const back = treeOf({ objects: moved });
  assert.equal(nth(present(back.notes, 'back.notes'), 0).x, 500);
  assert.equal(nth(present(back.root.children, 'back.root.children'), 2).text, 'Bee');
  /* what no mind map holds is not read */
  assert.equal(nodeOfLine(JSON.stringify({ id: 'x', kind: 'note', text: 'x' })), undefined);
  assert.equal(nodeOfLine(JSON.stringify({ id: '_map', kind: 'map', mode: 'tiny' })), undefined);
  assert.equal(nodeOfLine(JSON.stringify({ id: 'n', parent: '', order: 0, text: 't', mode: 'tiny' })), undefined);
});
