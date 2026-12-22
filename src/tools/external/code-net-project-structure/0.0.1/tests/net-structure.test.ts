/* The canvas of a .NET C# project's structure (client/operations.ts, client/layout.ts, client/figures.ts): what is put on
   it and where, how elements are linked and what a type is shown as, the figures and their anchors, what is wrong with a
   canvas, the check of its file against the source, and what a new one starts with. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { userTools } from '../../../../../core/loader/set';
import { typesInSource } from '../../../../libraries/library-dotnet/0.0.1/public';
import { figureName, figureOf, FIGURES } from '../client/figures';
import { anchorsOf, laidOut } from '../client/layout';
import * as ops from '../client/operations';
import type { StructureDocument } from '../document';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { checks } from '../service/checks/checks';
import { items } from '../service/items/items';

const READS = userTools().reads;
const empty = (): StructureDocument => ({ elements: [], relations: [] });
const FEEDER = {
  file: 'Network/Feeder.cs',
  ...typesInSource('namespace Atlas; public class Feeder { public int Length; public void Add() { } }')[0],
};
const SWITCH = { file: 'ISwitch.cs', ...typesInSource('namespace Atlas; interface ISwitch { void Close(); }')[0] };

function linked() {
  const doc = empty();
  const feeder = ops.addType(doc, { x: 0, y: 0 }, FEEDER);
  const pattern = ops.addFigure(doc, { x: 400, y: 0 }, 'pattern/observer');
  const arrow = ops.addRelation(doc, { id: feeder }, { id: pattern, anchor: 'observer-2' }, 'observes');
  return { doc, feeder, pattern, arrow };
}

test('every figure has its own name, sides to link and anchors on it, and its anchors have their own ids', () => {
  assert.equal(new Set(FIGURES.map(figureName)).size, FIGURES.length);
  for (const group of ['uml', 'flowchart', 'pattern']) {
    assert.ok(
      FIGURES.some(figure => figure.group === group),
      group,
    );
  }
  for (const figure of FIGURES) {
    const name = figureName(figure);
    assert.equal(figureOf(name), figure);
    const ids = figure.anchors.map(anchor => anchor.id);
    assert.equal(new Set(ids).size, ids.length, name);
    for (const side of ['top', 'right', 'bottom', 'left']) {
      assert.ok(ids.includes(side), `${name} has no ${side}`);
    }
    for (const { id, x, y } of figure.anchors) {
      assert.ok(x >= 0 && x <= 1 && y >= 0 && y <= 1, `${name}: ${id} is beside the figure`);
    }
    if (figure.group === 'pattern') {
      assert.ok(figure.about && figure.anchors.some(anchor => anchor.means), `${name} says nothing of its roles`);
    }
  }
});

test('a type is drawn as its form until it is shown as something else, and its arrows stay', () => {
  const { doc, feeder, arrow } = linked();
  const one = () => {
    const found = doc.elements.find(each => each.id === feeder);
    assert.ok(found?.is === 'type');
    return found;
  };
  assert.equal(figureName(ops.drawnAs(one())), 'uml/class');
  ops.reconnect(doc, arrow, 'to', { id: feeder });
  ops.reconnect(doc, arrow, 'to', { id: doc.elements[1].id, anchor: 'observer-1' });
  ops.showAs(doc, feeder, 'pattern/strategy');
  assert.equal(figureName(ops.drawnAs(one())), 'pattern/strategy');
  assert.equal(one().type, 'Atlas.Feeder');
  assert.equal(doc.relations.length, 1);
  assert.ok(anchorsOf(one()).some(anchor => anchor.id === 'strategy-1'));
  ops.showAs(doc, feeder, undefined, 2);
  assert.equal(one().figure, undefined);
  assert.deepEqual(ops.findingsOf(doc), []);
});

test('an arrow to an anchor its element has no more arrives at a side instead, and one that cannot be is refused', () => {
  const { doc, feeder, pattern } = linked();
  assert.match(ops.whyNotRelation(doc, { id: feeder }, { id: feeder }) ?? '', /itself/);
  assert.ok(ops.whyNotRelation(doc, { id: feeder }, { id: 'nowhere' }));
  assert.ok(ops.whyNotRelation(doc, { id: feeder }, { id: pattern, anchor: 'nowhere' }));
  ops.showAs(doc, pattern, 'flowchart/process');
  const { curves } = laidOut(doc);
  assert.equal(curves.size, 1);
  for (const curve of curves.values()) {
    assert.doesNotMatch(curve.d, /NaN/);
  }
});

test('a new element goes beside the one that is selected, on no other', () => {
  const { doc, feeder } = linked();
  const place = ops.placeForNew(doc, feeder);
  assert.equal(place.x, 280);
  const [, pattern] = doc.elements;
  assert.ok(place.y >= pattern.y + pattern.height, 'it is on the pattern beside it');
  assert.equal(ops.placeForNew(doc).x, 0);
  assert.deepEqual(ops.placeForNew(empty()), { x: 0, y: 0 });
});

test('what is taken away takes its arrows along', () => {
  const { doc, pattern } = linked();
  ops.removeAll(doc, [pattern]);
  assert.equal(doc.elements.length, 1);
  assert.deepEqual(doc.relations, []);
});

test('the check of a file names a type its C# file no longer declares, and a file that is gone', async () => {
  const doc = empty();
  ops.addType(doc, { x: 0, y: 0 }, FEEDER);
  ops.addType(doc, { x: 300, y: 0 }, SWITCH);
  const SOURCES: Readonly<Record<string, string>> = { 'Network/Feeder.cs': 'namespace Atlas; class Cable { }' };
  const found = await checks({
    text: '',
    document: doc,
    beside: path => Promise.resolve(SOURCES[path]),
  } as Parameters<typeof checks>[0]);
  assert.deepEqual(found, [
    ops.missingSaid('Atlas.Feeder', 'Network/Feeder.cs'),
    ops.missingSaid('Atlas.ISwitch', 'ISwitch.cs'),
  ]);
  /* an arrow that leads nowhere is named without the source */
  doc.relations.push({ id: 'r', from: doc.elements[0].id, to: 'nowhere' });
  assert.equal(ops.findingsOf(doc).length, 1);
});

test('a new canvas is one its tool reads, with nothing wrong in it, and an empty one holds nothing', () => {
  const example = newExampleFile();
  assert.equal(READS.netstructure(example), undefined);
  assert.deepEqual(ops.findingsOf(example), []);
  assert.deepEqual(
    example.elements.map(one => one.is),
    ['note', 'figure'],
  );
  assert.notEqual(newExampleFile().elements[0].id, example.elements[0].id);
  assert.deepEqual(newEmptyFile(), empty());
  assert.ok(READS.netstructure({ elements: [{ id: 'a', is: 'cloud' }], relations: [] }));
});

test('Link lists the elements, and gives one another id with the arrows that name it', () => {
  const { doc, feeder, pattern } = linked();
  assert.deepEqual(
    items.items(doc).map(one => [one.key, one.name]),
    [
      [feeder, 'Feeder'],
      [pattern, 'Observer'],
    ],
  );
  const updated = items.update(doc, { key: pattern, newId: 'shared', name: 'Watchers' });
  assert.equal(updated?.relations[0].to, 'shared');
  assert.equal(updated?.elements[1].id, 'shared');
  assert.equal(items.items(updated)[1].name, 'Watchers');
  assert.equal(items.update(doc, { key: 'nowhere', newId: 'x' }), undefined);
});
