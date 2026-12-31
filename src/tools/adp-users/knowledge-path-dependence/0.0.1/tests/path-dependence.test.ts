/* What a path dependency graph works out from its values (format/route.ts), and what a person does to it
   (format/operations.ts): another value leads the main path elsewhere, and what happened stays as it is said. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { PathDocument, PathWay } from '../document';
import { form } from '../disk/disk';
import { newExampleFile } from '../disk/starter';
import { findingsOf } from '../format/findings';
import {
  addAfter,
  addBeside,
  addGravity,
  addPath,
  addWay,
  elementsOf,
  join,
  placeIn,
  removeElements,
  setText,
  setWay,
  splitWay,
  stepNamed,
} from '../format/operations';
import { STEP_BOX, arrange } from '../format/places';
import { differs, startsOf, worked } from '../format/route';
import { nth, present } from '../../../../../core/platform/present';

const ATLAS = 'examples/atlas-platform/documentation/how-keyboards-got-their-keys.adp';
const atlas = (): PathDocument => form.text.read(readFileSync(ATLAS, 'utf8')) as PathDocument;
const endOf = (doc: PathDocument): string => stepNamed(doc, [...worked(doc).mainSteps].at(-1) ?? '');
const to = (doc: PathDocument, name: string): PathWay =>
  present(
    doc.ways.find(way => stepNamed(doc, way.to) === name),
    name,
  );

test('the values of the keyboards explain what happened at every door, and the main path is the one that was taken', () => {
  const doc = atlas();
  const result = worked(doc);
  assert.deepEqual(
    doc.ways.filter(way => differs(way, result.ways.get(way.id)?.verdict)).map(way => stepNamed(doc, way.to)),
    [],
  );
  assert.equal(result.turn, null);
  assert.deepEqual(findingsOf(doc), []);
});

test('another value leads the main path elsewhere, ahead and in what has been, and says where it leaves what happened', () => {
  const doc = atlas();
  const ahead = to(doc, 'The layout follows the person');
  assert.notEqual(endOf(doc), 'The layout follows the person');
  ahead.distance = 30;
  assert.equal(endOf(doc), 'The layout follows the person');
  assert.equal(worked(doc).turn, null, 'what lies ahead leaves nothing that happened');
  const simpler = to(doc, 'Dvorak');
  simpler.pull = present(worked(doc).ways.get(simpler.id), 'its values').mainAt;
  const turn = present(worked(doc).turn, 'a turn');
  if (simpler.pull <= 100) {
    assert.equal(turn.takes, simpler.id);
  }
});

test('gravity holds a door shut in proportion to how far it departs, and is less where the path departed', () => {
  const doc = newExampleFile();
  const tunnel = to(doc, 'Straight through the hill');
  const before = present(worked(doc).ways.get(tunnel.id), 'tunnel');
  assert.ok(before.against > 0);
  tunnel.distance /= 2;
  const after = present(worked(doc).ways.get(tunnel.id), 'tunnel');
  assert.ok(Math.abs(after.against * 2 - before.against) < 0.001);
  tunnel.pull = after.mainAt;
  assert.equal(worked(doc).ways.get(tunnel.id)?.verdict, 'main', 'with what the Properties say it needs it is taken');
  tunnel.pull = after.opensAt;
  assert.notEqual(worked(doc).ways.get(tunnel.id)?.verdict, 'ajar');
  doc.gravity = [];
  assert.equal(worked(doc).ways.get(tunnel.id)?.against, 0);
});

test('a path that leads back, a graph without a start and an empty one are worked out as well', () => {
  const doc = newExampleFile();
  addWay(doc, doc.steps.length - 1, 0);
  assert.deepEqual(startsOf(doc), [nth(doc.steps, 0).id]);
  assert.ok(worked(doc).main.size > 0);
  assert.equal(worked({ steps: [], ways: [], gravity: [] }).main.size, 0);
});

test('paths are begun, gone on with and branched, and a step is put on one', () => {
  const doc: PathDocument = { steps: [], ways: [], gravity: [] };
  assert.equal(addPath(doc), 's.0');
  assert.equal(doc.ways.length, 1);
  const on = addAfter(doc, 1);
  const beside = addBeside(doc, placeIn('s', on));
  assert.deepEqual(
    doc.ways.slice(1).map(way => way.from),
    [nth(doc.steps, 1).id, nth(doc.steps, 1).id],
    'the alternative begins where the other does',
  );
  assert.ok(nth(doc.ways, 2).distance > nth(doc.ways, 1).distance, 'and departs further');
  const made = splitWay(doc, 0);
  assert.equal(nth(doc.ways, 0).to, nth(doc.steps, placeIn('s', made)).id);
  const other = addPath(doc);
  assert.deepEqual(startsOf(doc).length, 2);
  assert.equal(join(doc, on, on), '', 'no step leads to itself');
  assert.equal(join(doc, other, beside).startsWith('w.'), true);
  const count = doc.ways.length;
  join(doc, other, beside);
  assert.equal(doc.ways.length, count, 'a way that is there is not made twice');
});

test('one way out of a step became the main path: another that had is one that opened', () => {
  const doc = newExampleFile();
  setWay(doc, 1, { happened: 'taken' });
  assert.deepEqual([nth(doc.ways, 0).happened, nth(doc.ways, 1).happened], ['opened', 'taken']);
  setWay(doc, 1, { pull: 180, distance: -4 });
  assert.deepEqual([nth(doc.ways, 1).pull, nth(doc.ways, 1).distance], [100, 0]);
});

test('gravity goes with its step, moves to another and is taken away with it; texts that are emptied are gone', () => {
  const doc = newExampleFile();
  const made = addGravity(doc, 0);
  join(doc, made, 's.1');
  assert.equal(nth(doc.gravity, 2).step, nth(doc.steps, 1).id);
  setText(doc, 's.1', 'icon', 'road');
  assert.equal(nth(doc.steps, 1).icon, 'road');
  setText(doc, 's.1', 'icon', '');
  assert.ok(!('icon' in nth(doc.steps, 1)));
  removeElements(doc, ['s.1']);
  assert.equal(doc.gravity.length, 1);
  assert.deepEqual(findingsOf(doc), []);
  removeElements(doc, elementsOf(doc));
  assert.deepEqual(doc, { steps: [], ways: [], gravity: [] });
});

test('a graph that is arranged leads from left to right, with no two of its steps on each other', () => {
  const doc = atlas();
  arrange(doc);
  for (const [at, one] of doc.steps.entries()) {
    for (const other of doc.steps.slice(at + 1)) {
      assert.ok(
        Math.abs(one.x - other.x) >= STEP_BOX.width || Math.abs(one.y - other.y) >= STEP_BOX.height,
        `${one.name} is on ${other.name}`,
      );
    }
  }
  for (const way of doc.ways) {
    const [from, onto] = [way.from, way.to].map(id =>
      present(
        doc.steps.find(step => step.id === id),
        id,
      ),
    );
    assert.ok(present(from, 'from').x < present(onto, 'to').x);
  }
});
