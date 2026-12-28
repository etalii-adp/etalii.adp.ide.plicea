/* The groups of tabs the document area is split into, as plain data (portal/ide/documents/split-layout.ts): a group splits in
   two, goes again with the other part of its split in its place, finds the group at its right as Open in Right Split
   does, and the layout is kept and read back with the active group's tabs from the window's state. */
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  activeGroupId,
  besideOf,
  groupsOf,
  keptLayout,
  layoutOf,
  rightOf,
  setActiveGroupId,
  settledLayout,
  siblingsOf,
  splitAt,
  without,
  type Group,
  type Layout,
} from '../../src/core/client/portal/ide/documents/split-layout';
import type { Item } from '../../src/core/client/portal/ide/types';
import { standIn } from '../support/stand-in';

const item = (id: string): Item => standIn<Item>({ id, name: id });
const [a, b, c] = [item('a'), item('b'), item('c')];
const group = (id: string, ...tabs: Item[]): Group => ({ group: id, tabs, document: present(tabs[0], 'tabs[0]') });
const names = (layout: Layout): string[] => groupsOf(layout).map(one => one.group);

test('a group splits at its right, below it, or before it, and goes again', () => {
  const one = group('one', a);
  const two = group('two', b);
  const three = group('three', c);
  let layout: Layout = splitAt(one, one, two, 'right');
  assert.deepEqual(names(layout), ['one', 'two']);
  layout = splitAt(layout, two, three, 'down', true);
  assert.deepEqual(names(layout), ['one', 'three', 'two'], 'the new group goes above the one it split');
  assert.equal(rightOf(layout, one)?.group, 'three', 'the group at the right of the first is the first of the right');
  assert.equal(rightOf(layout, two), undefined, 'nothing is at the right of the right part');
  assert.equal(besideOf(layout, two)?.group, 'three');
  assert.deepEqual(
    siblingsOf(layout, two).map(one => one.group),
    ['three'],
  );
  layout = without(layout, three);
  assert.deepEqual(names(layout), ['one', 'two'], 'the other part of its split takes its place');
  layout = without(layout, one);
  assert.deepEqual(layout, two, 'one group is all there is');
  assert.equal(without(two, two), two, 'the only group stays');
});

test('the layout is kept with the active group from the window, and read back as it was', () => {
  const one = group('one', a, b);
  const two = group('two', c);
  const layout = splitAt(one, one, two, 'down');
  const kept = keptLayout(layout, { tabs: [c, a], document: a }, tab => tab.id, 'two');
  assert.deepEqual(kept, {
    tabIds: [],
    documentId: '',
    active: false,
    split: 'down',
    ratio: 0.5,
    parts: [
      { tabIds: ['a', 'b'], documentId: 'a', active: false, split: '', ratio: 0, parts: [] },
      { tabIds: ['c', 'a'], documentId: 'a', active: true, split: '', ratio: 0, parts: [] },
    ],
  });
  assert.equal(
    keptLayout(one, { tabs: [a], document: a }, tab => tab.id, 'one'),
    undefined,
    'one group is not kept',
  );
  const items = new Map([a, b].map(one => [one.id, one]));
  const read = layoutOf(kept, id => items.get(id), { tabs: [a], document: a });
  const [first, second] = groupsOf(read);
  assert.deepEqual(present(first, 'first').tabs, [a, b], 'what is gone (c) is left out');
  assert.deepEqual(
    [present(second, 'second').tabs, present(second, 'second').document],
    [[a], a],
    'the active group holds what the window holds',
  );
  assert.equal(activeGroupId(), present(second, 'second').group, 'and is the active one');
  const single = layoutOf(undefined, id => items.get(id), { tabs: [b], document: b });
  assert.deepEqual(
    groupsOf(single).map(one => one.tabs),
    [[b]],
    'nothing kept is one group',
  );
});

test('a group of which nothing is left goes, and the others give way to what is there', () => {
  const one = group('one', a);
  const two = group('two', b, c);
  setActiveGroupId('one');
  const layout = splitAt(one, one, two, 'right');
  const settled = settledLayout(
    layout,
    tab => tab !== b,
    () => a,
  );
  const after = present(groupsOf(settled)[1], 'groupsOf(settled)[1]');
  assert.deepEqual([after.tabs, after.document], [[c, a], a], 'b is gone: its group shows the nearest item');
});
