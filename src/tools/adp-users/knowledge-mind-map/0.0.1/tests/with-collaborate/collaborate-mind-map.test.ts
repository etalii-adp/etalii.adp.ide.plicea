/* A mind map shared with others (spec 102, applied to the mind map): its nodes as objects with ids and orders, a node
   that is moved or added changing that node alone, two people moving nodes among the same siblings at once ending
   alike everywhere, Undo of one's own move, a branch that is deleted while another adds to it, and a whole
   collaboration of a host's page with two guests, where every page ends with the same mind map. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collaborateOf } from '../../../../../base/collaborate/0.0.1/client/public';
import { Hostings, type Page } from '../../../../../base/collaborate/0.0.1/client/public';
import type { Item } from '../../../../../../core/client/portal/ide/types';
import { form as mindMapForm } from '../../service/collaborate/collaborate';
import { GuestCollaboration } from '../../../../../ide/ide-collaboration/0.0.1/client/public';
import { linkOf } from '../../../../../ide/ide-collaboration/0.0.1/client/public';
import {
  MIND_LINES,
  nodeOfLine,
  treeOf,
  type MindObject,
  type MindShared,
  type MindTree,
  type MindTreeNode,
} from '../../service/collaborate/nodes';
import { needsIds, nodesOf } from '../../service/collaborate/nodes-of';
import { applied, changeOf, Steps } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { Room, settle } from '../../../../../../../test/support/for-tools';
import { sharedFormOf } from '../../../../../base/collaborate/0.0.1/service/public';
import { leading, nth, present } from '../../../../../../core/platform/present';
import { standIn } from '../../../../../../../test/support/stand-in';
import { mergedDocument } from '../../../../../../core/storage/collaborate/patch';
import { followNodes } from '../../client/follow';

/* a mind map whose nodes have ids: the central topic r, its branches a, b, c, d, and x under a */
const tree = (): MindTree => ({
  root: {
    id: 'r',
    text: 'Topic',
    children: [
      { id: 'a', text: 'A', children: [{ id: 'x', text: 'X' }] },
      { id: 'b', text: 'B' },
      { id: 'c', text: 'C' },
      { id: 'd', text: 'D' },
    ],
  },
});
/* the texts of the branches of a node of a tree, in their order */
const under = (doc: MindTree, id = 'r'): string[] => {
  const find = (node: MindTreeNode): MindTreeNode | undefined =>
    node.id === id ? node : (node.children ?? []).map(find).find(found => found);
  return (find(doc.root)?.children ?? []).map(child => child.text);
};
/* a node moved to another place among its siblings, as the mind map's tool moves it */
function moved(doc: MindTree, parent: string, from: number, to: number): MindTree {
  const copy = structuredClone(doc);
  const find = (node: MindTreeNode): MindTreeNode | undefined =>
    node.id === parent ? node : (node.children ?? []).map(find).find(found => found);
  const row = present(
    present(find(copy.root), 'find(copy.root)').children,
    "present(find(copy.root), 'find(copy.root)').children",
  );
  const [node] = leading(row.splice(from, 1), 1);
  row.splice(to, 0, node);
  return copy;
}

test('a mind map is its nodes and back, and a node without an id gets one', () => {
  const shared = nodesOf(tree());
  assert.deepEqual(treeOf(shared), tree());
  for (const node of shared.objects) {
    assert.deepEqual(nodeOfLine(MIND_LINES.lineOf(node)), node);
  }
  assert.equal(needsIds(tree()), false);
  const plain: MindTree = { root: { text: 'Topic', children: [{ text: 'One' }, { text: 'Two' }] } };
  assert.equal(needsIds(plain), true);
  const named = treeOf(nodesOf(plain));
  assert.equal(needsIds(named), false);
  assert.deepEqual(under(named, named.root.id), ['One', 'Two']);
  /* a line that is no node is refused */
  assert.equal(nodeOfLine('{"id":"a","parent":"a","order":0,"text":"A"}'), undefined);
  assert.equal(nodeOfLine('{"id":"a","parent":"","order":0,"text":"A","extra":1}'), undefined);
  assert.equal(nodeOfLine('not json'), undefined);
});

test('a node that is moved or added is the only node that changes', () => {
  const before = nodesOf(tree());
  const move = changeOf(before, nodesOf(moved(tree(), 'r', 3, 1), before), MIND_LINES);
  assert.deepEqual(
    move.set.map(node => node.id),
    ['d'],
  );
  assert.deepEqual(move.remove, []);
  const added = structuredClone(tree());
  present(added.root.children, 'added.root.children').splice(2, 0, { text: 'New branch' });
  const add = changeOf(before, nodesOf(added, before), MIND_LINES);
  assert.equal(add.set.length, 1);
  assert.equal((add.set[0] as MindObject).text, 'New branch');
  assert.deepEqual(under(treeOf(applied(before, add, MIND_LINES))), ['A', 'B', 'New branch', 'C', 'D']);
});

test('two moves among the same siblings at once end alike, each where it was put', () => {
  const start = nodesOf(tree());
  /* Ana moves D to the front, Bo moves A to the end, both on the mind map as it was */
  const ana = changeOf(start, nodesOf(moved(tree(), 'r', 3, 0), start), MIND_LINES);
  const bo = changeOf(start, nodesOf(moved(tree(), 'r', 0, 3), start), MIND_LINES);
  const one = applied(applied(start, ana, MIND_LINES), bo, MIND_LINES);
  const other = applied(applied(start, bo, MIND_LINES), ana, MIND_LINES);
  assert.deepEqual(under(treeOf(one)), ['D', 'B', 'C', 'A']);
  assert.deepEqual(treeOf(one), treeOf(other));
});

test('Undo of a move puts the node back, after another moved a node too', () => {
  const steps = new Steps(id => id, MIND_LINES);
  let doc: MindShared = nodesOf(tree());
  const did = (who: string, after: MindTree): void => {
    const change = changeOf(doc, nodesOf(after, doc), MIND_LINES);
    steps.did(who, 'Move', doc, change);
    doc = applied(doc, change, MIND_LINES);
  };
  did('ana', moved(treeOf(doc), 'r', 3, 0));
  did('bo', moved(treeOf(doc), 'r', 1, 3));
  assert.deepEqual(under(treeOf(doc)), ['D', 'B', 'C', 'A']);
  const taken = steps.undo('ana', doc);
  assert.ok(!('refused' in taken));
  doc = applied(doc, taken.change as never, MIND_LINES);
  /* D is back at its own place, after C; A, which Bo moved there meanwhile, stays there too */
  assert.deepEqual(under(treeOf(doc)), ['B', 'C', 'A', 'D']);
});

test('a branch that is added under a node another deleted is gone everywhere', () => {
  const start = nodesOf(tree());
  const deleted = structuredClone(tree());
  present(deleted.root.children, 'deleted.root.children').splice(0, 1);
  const remove = changeOf(start, nodesOf(deleted, start), MIND_LINES);
  assert.deepEqual([...remove.remove].sort(), ['a', 'x']);
  const grown = structuredClone(tree());
  present(
    nth(present(grown.root.children, 'grown.root.children'), 0).children,
    "present(grown.root.children, 'grown.root.children')[0].ch...",
  ).push({ text: 'Y' });
  const add = changeOf(start, nodesOf(grown, start), MIND_LINES);
  const after = applied(applied(start, remove, MIND_LINES), add, MIND_LINES);
  assert.deepEqual(under(treeOf(after)), ['B', 'C', 'D']);
  assert.equal(after.objects.length, 4);
});

test('a node moved under another node is that one node changed, and goes there everywhere with what is under it', () => {
  const start = nodesOf(tree());
  /* A, with X under it, goes under C */
  const moving = structuredClone(tree());
  const [a] = leading(present(moving.root.children, 'moving.root.children').splice(0, 1), 1);
  nth(present(moving.root.children, 'moving.root.children'), 1).children = [a];
  const move = changeOf(start, nodesOf(moving, start), MIND_LINES);
  assert.deepEqual(
    move.set.map(node => [node.id, (node as MindObject).parent]),
    [['a', 'c']],
  );
  const after = treeOf(applied(start, move, MIND_LINES));
  assert.deepEqual(under(after), ['B', 'C', 'D']);
  assert.deepEqual(under(after, 'c'), ['A']);
  assert.deepEqual(under(after, 'a'), ['X']);
});

test('two nodes each moved under the other at once are both kept, alike everywhere', () => {
  const start = nodesOf(tree());
  /* Ana moves B under C while Bo moves C under B, both on the mind map as it was */
  const under0 = (child: number, parent: number): MindTree => {
    const copy = structuredClone(tree());
    const row = present(copy.root.children, 'copy.root.children');
    const [node] = leading(row.splice(child, 1), 1);
    (nth(row, parent > child ? parent - 1 : parent).children ??= []).push(node);
    return copy;
  };
  const ana = changeOf(start, nodesOf(under0(1, 2), start), MIND_LINES);
  const bo = changeOf(start, nodesOf(under0(2, 1), start), MIND_LINES);
  const one = applied(applied(start, ana, MIND_LINES), bo, MIND_LINES);
  const other = applied(applied(start, bo, MIND_LINES), ana, MIND_LINES);
  assert.equal(one.objects.length, 6, 'no node is lost');
  assert.deepEqual(treeOf(one), treeOf(other));
  /* of the ring of B and C, B (the least id) is under the central topic again, by the order it had, with C under it */
  assert.deepEqual(under(treeOf(one)), ['A', 'B', 'D']);
  assert.deepEqual(under(treeOf(one), 'b'), ['C']);
});

/* ---- a whole collaboration ---------------------------------------------------------------------------------- */

const ROOT = standIn<Item>({ id: 'root000000', name: 'Atlas Platform', kind: 'structure-solution', parent: null });
const MAP = standIn<Item>({ id: 'mmap000000', name: 'Ideas', kind: 'knowledge-mind-map', parent: ROOT });

/* a page that holds one mind map in memory, as its file does: JSON of its tree, read anew after each write */
function page(start: MindTree) {
  const room = new Room();
  let doc: unknown = JSON.parse(JSON.stringify(start));
  const ide: Page = {
    doc: () => doc,
    write: (_item, next) => {
      doc = JSON.parse(JSON.stringify(next));
      return Promise.resolve();
    },
    now: item => item,
    onArrive: () => () => undefined,
    redraw: () => undefined,
    wire: () => room.join(),
    sharedView: () => 'https://example.test/adp/collaborate/',
  };
  const hostings = new Hostings(ide);
  return { room, hostings, collaborate: collaborateOf(hostings, () => undefined), doc: () => doc as MindTree };
}
function guest(room: Room, address: string, name: string) {
  const parts = linkOf(new URL(address).hash);
  assert.ok(!('wrong' in parts));
  const told = { doc: undefined as MindTree | undefined, kind: '' };
  const collaboration = new GuestCollaboration(room.join(), parts.host, sharedFormOf, {
    drawing: (shared, identity, form) => {
      told.doc = form.docOf(shared) as MindTree;
      told.kind = identity.kind;
    },
  });
  collaboration.join(parts.link, name);
  return { collaboration, told };
}
/* a tree with the order of every branch, without what differs only in form */
const plain = (doc: MindTree | undefined): unknown => JSON.parse(JSON.stringify(doc ?? null));

test('a mind map is shared: Collaborate is offered on it, its nodes get ids once, and every page ends alike', async () => {
  const host = page({ root: { text: 'Topic', children: [{ text: 'A' }, { text: 'B' }, { text: 'C' }] } });
  const offered = host.collaborate.offer(MAP);
  assert.ok(offered && typeof offered === 'object' && 'label' in offered);
  assert.equal(offered.label, 'Collaborate');
  const { link } = await host.hostings.start(MAP, { name: 'Peter', access: 'edit' });
  await settle();
  /* the mind map was written with an id on every node, as no step of anyone */
  assert.equal(needsIds(host.doc()), false);
  const ana = guest(host.room, link, 'Ana');
  const bo = guest(host.room, link, 'Bo');
  await settle();
  assert.equal(ana.told.kind, mindMapForm.fileKind);
  assert.deepEqual(plain(ana.told.doc), plain(host.doc()));
  /* Ana renames B while Bo moves C to the front and the host adds a branch under A */
  const renamed = structuredClone(present(ana.told.doc, 'ana.told.doc'));
  nth(present(renamed.root.children, 'renamed.root.children'), 1).text = 'Bee';
  ana.collaboration.changed(renamed, 'Change');
  const reordered = structuredClone(present(bo.told.doc, 'bo.told.doc'));
  present(reordered.root.children, 'reordered.root.children').unshift(
    present(
      present(reordered.root.children, 'reordered.root.children').pop(),
      "present(reordered.root.children, 'reordered.root.children...",
    ),
  );
  bo.collaboration.changed(reordered, 'Change');
  const grown = structuredClone(host.doc());
  nth(present(grown.root.children, 'grown.root.children'), 0).children = [{ text: 'Under A' }];
  await present(host.hostings.of(MAP), 'host.hostings.of(MAP)').collaboration.hostChanged(grown, 'Change');
  await settle();
  assert.deepEqual(under(host.doc(), host.doc().root.id), ['C', 'A', 'Bee']);
  assert.deepEqual(under(host.doc(), nth(present(host.doc().root.children, 'host.doc().root.children'), 1).id), [
    'Under A',
  ]);
  assert.deepEqual(plain(ana.told.doc), plain(host.doc()));
  assert.deepEqual(plain(bo.told.doc), plain(host.doc()));
  /* Bo takes back his own move, and Ana's rename stays */
  bo.collaboration.undo();
  await settle();
  assert.deepEqual(under(host.doc(), host.doc().root.id), ['A', 'Bee', 'C']);
  assert.deepEqual(plain(ana.told.doc), plain(host.doc()));
  await host.hostings.stopAll();
});

test('a name typed in a mind map another changed meanwhile lands on the branch it was typed for, and keeps what the other did', () => {
  const drawn = tree();
  const now = tree();
  present(now.root.children, 'now.root.children').splice(0, 2, { id: 'new', text: 'Of another' });
  assert.equal(followNodes(drawn, now).still, false);
  assert.equal(followNodes(drawn, now).at('r.2'), 'r.1');
  assert.equal(followNodes(drawn, now).at('r.0.0'), undefined);
  const after = structuredClone(drawn);
  nth(present(after.root.children, 'after.root.children'), 2).text = 'Named';
  const form = present(sharedFormOf('knowledge-mind-map'), "sharedFormOf('knowledge-mind-map')");
  assert.deepEqual(under(mergedDocument(form, drawn, now, after) as MindTree), ['Of another', 'Named', 'D']);
});
