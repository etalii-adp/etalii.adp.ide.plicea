/* What a Kanban board offers the agent (service/agent/agent.ts): the board in words, and functions that each answer a new
   document, leave the one they were given as it was, and refuse what is not what they say it is. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agent } from '../service/agent/agent';
import type { KanbanDocument } from '../document';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { nth, present } from '../../../../../core/platform/present';

const run = (doc: KanbanDocument, name: string, args: Record<string, unknown>) =>
  present(
    agent.functions.find(fn => fn.name === name),
    name,
  ).run(doc, args);
const changed = (doc: KanbanDocument, name: string, args: Record<string, unknown>): KanbanDocument =>
  present(run(doc, name, args).document, 'its document');
const titles = (doc: KanbanDocument): string => doc.items.map(one => one.title).join(', ');

test('the agent reads a board in words: its columns with their limits, and what is in each place', () => {
  const doc = newExampleFile();
  assert.deepEqual(agent.read(agent.write(doc)), doc);
  const said = agent.describe(doc);
  assert.match(said, /"Doing" \(id \w+\): 1 item of 3 at most; color blue/);
  assert.match(said, /Doing:\n- "Drag me to Done"/);
  assert.match(said, /#start \(2\)/);
});

test('the agent does on a board what a person can, and the one it was given stays', () => {
  const empty = newEmptyFile();
  let doc = changed(empty, 'add_board_column', { name: 'To do' });
  assert.equal(empty.columns.length, 0);
  doc = changed(doc, 'add_board_column', { name: 'Done' });
  doc = changed(doc, 'add_board_column', { name: 'Doing', limit: 2, before: 'Done' });
  doc = changed(doc, 'add_board_swimlane', { name: 'Roof', color: 'red' });
  doc = changed(doc, 'add_board_item', { title: 'Buy tiles', description: '**400** of them', tags: ['#shop'] });
  doc = changed(doc, 'add_board_item', { title: 'Lay tiles', swimlane: 'Roof', assignee: 'Mira' });
  doc = changed(doc, 'move_board_item', { board_item: 'Buy tiles', column: 'Doing', swimlane: 'Roof' });
  doc = changed(doc, 'move_board_item', { board_item: 'Lay tiles', before: 'Buy tiles' });
  assert.equal(titles(doc), 'Lay tiles, Buy tiles');
  assert.equal(nth(doc.items, 0).column, nth(doc.columns, 1).id);
  doc = changed(doc, 'change_board_item', {
    board_item: 'Buy tiles',
    title: 'Order tiles',
    tags: [],
    assignee: 'Mira',
  });
  assert.deepEqual([nth(doc.items, 1).tags, nth(doc.items, 1).text], [undefined, '**400** of them']);
  assert.match(run(doc, 'find_board_items', { assignee: 'mira', column: 'Doing' }).said, /^2 items:/);
  assert.match(run(doc, 'find_board_items', { swimlane: '' }).said, /^0 items:/);
  doc = changed(doc, 'change_board_column', { column: 'Doing', limit: 0, name: 'Busy' });
  doc = changed(doc, 'move_board_column', { column: 'Busy' });
  assert.equal(nth(doc.columns, 2).name, 'Busy');
  const without = run(doc, 'remove_board_column', { column: 'Busy' });
  assert.match(without.said, /Its 2 items are in "Done" now/);
  doc = changed(doc, 'remove_board_swimlane', { swimlane: 'Roof' });
  doc = changed(doc, 'remove_board_item', { board_item: 'Lay tiles' });
  assert.equal(titles(doc), 'Order tiles');
});

test('the agent brings many items in at once, with the places they name, and what cannot be is refused alone', () => {
  const answer = run(newEmptyFile(), 'import_board_items', {
    items: [
      { title: 'Buy tiles', column: 'To do', swimlane: 'Roof' },
      { title: 'Lay tiles', column: 'to do', color: 'pink' },
      { column: 'Later' },
      { title: 'Paint', column: 'Later' },
    ],
  });
  const doc = present(answer.document, 'its document');
  assert.equal(titles(doc), 'Buy tiles, Paint');
  assert.deepEqual([doc.columns.length, doc.lanes.length], [2, 1]);
  assert.match(answer.said, /Refused 2 .*2: color is one of.*3: title/);
});

test('the agent is refused what is not there or not what it says, and nothing changes', () => {
  const doc = newExampleFile();
  const was = structuredClone(doc);
  const item = 'Drag me to Done';
  const refused: ReadonlyArray<[name: string, args: Record<string, unknown>, why: RegExp]> = [
    ['add_board_item', { title: 'A', column: 'Nowhere' }, /Nowhere/],
    ['change_board_item', { board_item: item }, /Say what to change/],
    ['change_board_item', { board_item: item, color: 'pink' }, /color is one of/],
    ['move_board_item', { board_item: item }, /Say where it goes/],
    [
      'move_board_item',
      { board_item: item, column: 'Done', before: 'Write down what has to be done' },
      /another place/,
    ],
    ['change_board_column', { column: 'Doing' }, /Say what to change/],
    ['move_board_swimlane', { swimlane: 'Roof' }, /Roof/],
    ['remove_board_item', { board_item: 'Nothing' }, /Nothing/],
  ];
  for (const [name, args, why] of refused) {
    assert.throws(() => run(doc, name, args), why, name);
  }
  assert.deepEqual(doc, was);
});
