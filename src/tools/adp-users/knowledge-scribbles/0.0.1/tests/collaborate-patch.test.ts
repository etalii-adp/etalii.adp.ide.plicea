/* The changes of a shared drawing and Undo of one's own steps (spec 102, data-model.md, research R5 and R8; user story
   3; FR-017 to FR-020): a change travels as the lines of a file; each participant takes back its own steps alone, and
   what another changed since stays. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lineOfObject } from '../disk/disk';
import type { ScribblesDocument, ScribblesObject } from '../document';
import {
  applied,
  changeFrom,
  changeOf,
  KEPT_STEPS,
  patchOf,
  Steps,
  type Change,
} from '../../../../ide/ide-collaboration/0.0.1/public';
import { LINES } from '../service/collaborate/collaborate';
import { insideOf, standIn } from '../../../../../../test/support/stand-in';
import { nth, present } from '../../../../../core/platform/present';

const shape = (id: string, more: Partial<ScribblesObject> = {}): ScribblesObject =>
  standIn<ScribblesObject>({
    id,
    type: 'shape',
    order: 1,
    x: 0,
    y: 0,
    width: 40,
    height: 20,
    primitive: 'basic/rectangle',
    ...more,
  });
const stroke = (id: string): ScribblesObject =>
  standIn<ScribblesObject>({ id, type: 'stroke', order: 2, x: 0, y: 0, width: 10, height: 10, points: [0, 0, 10, 10] });
const drawing = (...objects: ScribblesObject[]): ScribblesDocument => ({ objects });
const lines = (document: ScribblesDocument): string[] => document.objects.map(lineOfObject).sort();
const names: Record<string, string> = { h: 'Peter', a: 'Ana', b: 'Bo' };

/* a participant makes a change: it is applied, and kept as that participant's step */
function make(steps: Steps, who: string, document: ScribblesDocument, after: ScribblesDocument, label: string) {
  const change = changeOf(document, after, LINES);
  steps.did(who, label, document, change);
  return applied(document, change, LINES);
}
const take = (document: ScribblesDocument, taken: ReturnType<Steps['undo']>): ScribblesDocument => {
  assert.ok(!('refused' in taken), 'refused' in taken ? taken.refused : '');
  return applied(document, (taken as { change: Change }).change, LINES);
};

test('a change is what was added, changed and removed, and travels as the lines of a file', () => {
  const before = drawing(shape('aaaaaaaaaa'), shape('bbbbbbbbbb'));
  const after = drawing(shape('aaaaaaaaaa', { x: 50 }), stroke('cccccccccc'));
  const change = changeOf(before, after, LINES);
  assert.deepEqual(
    change.set.map(o => o.id),
    ['aaaaaaaaaa', 'cccccccccc'],
  );
  assert.deepEqual(change.remove, ['bbbbbbbbbb']);
  const back = changeFrom(patchOf(change, 'Move', LINES), LINES);
  assert.ok(!('wrong' in back));
  assert.deepEqual(lines(applied(before, back, LINES)), lines(after));
});

test('a line of a change that a file could not hold, or an object twice, is refused whole', () => {
  assert.ok('wrong' in changeFrom({ set: ['  - { id: x, type: rocket, order: 1 }'], remove: [], label: 'X' }, LINES));
  assert.ok('wrong' in changeFrom({ set: ['<script>alert(1)</script>'], remove: [], label: 'X' }, LINES));
  const line = lineOfObject(shape('aaaaaaaaaa'));
  assert.ok('wrong' in changeFrom({ set: [line, line], remove: [], label: 'X' }, LINES));
  assert.ok('wrong' in changeFrom({ set: [line], remove: ['aaaaaaaaaa'], label: 'X' }, LINES));
});

test('an end of a line that names a shape the change does not hold stays attached', () => {
  const line = standIn<ScribblesObject>({
    id: 'llllllllll',
    type: 'line',
    order: 3,
    from: { object: 'aaaaaaaaaa', anchor: 'right', x: 40, y: 10 },
    to: { x: 100, y: 10 },
  });
  const back = changeFrom(patchOf({ set: [line], remove: [] }, 'Line', LINES), LINES) as Change;
  assert.equal(insideOf<{ from: { object?: string } }>(nth(back.set, 0)).from.object, 'aaaaaaaaaa');
});

test("each participant undoes its own last step, and the others' work stays", () => {
  const steps = new Steps(id => present(names[id], 'names[id]'), LINES);
  let doc = drawing(shape('aaaaaaaaaa'));
  doc = make(steps, 'a', doc, drawing(shape('aaaaaaaaaa'), stroke('ssssssssss')), 'Stroke');
  doc = make(steps, 'h', doc, drawing(shape('aaaaaaaaaa', { x: 80 }), stroke('ssssssssss')), 'Move');
  assert.deepEqual(steps.labels('a'), { undo: 'Stroke', redo: '' });
  doc = take(doc, steps.undo('a', doc));
  assert.deepEqual(lines(doc), lines(drawing(shape('aaaaaaaaaa', { x: 80 }))));
  assert.deepEqual(steps.labels('a'), { undo: '', redo: 'Stroke' });
  assert.deepEqual(steps.labels('h'), { undo: 'Move', redo: '' });
  doc = take(doc, steps.redo('a', doc));
  assert.deepEqual(lines(doc), lines(drawing(shape('aaaaaaaaaa', { x: 80 }), stroke('ssssssssss'))));
});

test('Undo puts back only the properties that are still as the step left them', () => {
  const steps = new Steps(id => present(names[id], 'names[id]'), LINES);
  let doc = drawing(shape('aaaaaaaaaa'));
  doc = make(steps, 'a', doc, drawing(shape('aaaaaaaaaa', { x: 50, fill: 'red' })), 'Change');
  /* the host then turns the same shape blue */
  doc = make(steps, 'h', doc, drawing(shape('aaaaaaaaaa', { x: 50, fill: 'blue' })), 'Colour');
  doc = take(doc, steps.undo('a', doc));
  assert.deepEqual(lines(doc), lines(drawing(shape('aaaaaaaaaa', { x: 0, fill: 'blue' }))));
});

test('an Undo whose object another deleted is refused with who, and set aside', () => {
  const steps = new Steps(id => present(names[id], 'names[id]'), LINES);
  let doc = drawing(shape('aaaaaaaaaa'), shape('bbbbbbbbbb'));
  doc = make(steps, 'a', doc, drawing(shape('aaaaaaaaaa', { x: 5 }), shape('bbbbbbbbbb')), 'Move A');
  doc = make(steps, 'a', doc, drawing(shape('aaaaaaaaaa', { x: 5 }), shape('bbbbbbbbbb', { x: 9 })), 'Move B');
  doc = make(steps, 'h', doc, drawing(shape('aaaaaaaaaa', { x: 5 })), 'Delete');
  const taken = steps.undo('a', doc);
  assert.deepEqual(taken, { refused: 'The object was deleted by Peter.' });
  assert.equal(steps.labels('a').undo, 'Move A');
  doc = take(doc, steps.undo('a', doc));
  assert.deepEqual(lines(doc), lines(drawing(shape('aaaaaaaaaa'))));
});

test('Undo of an addition removes it, Undo of a removal brings it back', () => {
  const steps = new Steps(id => present(names[id], 'names[id]'), LINES);
  let doc = drawing(shape('aaaaaaaaaa'));
  doc = make(steps, 'b', doc, drawing(), 'Delete');
  doc = make(steps, 'b', doc, drawing(stroke('ssssssssss')), 'Stroke');
  doc = take(doc, steps.undo('b', doc));
  assert.deepEqual(lines(doc), []);
  doc = take(doc, steps.undo('b', doc));
  assert.deepEqual(lines(doc), lines(drawing(shape('aaaaaaaaaa'))));
  assert.deepEqual(steps.undo('b', doc), { refused: 'There is nothing to undo.' });
});

test('a new step drops what was undone, and fifty steps are kept', () => {
  const steps = new Steps(id => present(names[id], 'names[id]'), LINES);
  let doc = drawing(shape('aaaaaaaaaa'));
  for (let x = 1; x <= KEPT_STEPS + 5; x++) {
    doc = make(steps, 'a', doc, drawing(shape('aaaaaaaaaa', { x })), `Move ${x}`);
  }
  doc = take(doc, steps.undo('a', doc));
  doc = make(steps, 'a', doc, drawing(shape('aaaaaaaaaa', { y: 3, x: KEPT_STEPS + 4 })), 'Nudge');
  assert.equal(steps.labels('a').redo, '');
  let undone = 0;
  for (let taken = steps.undo('a', doc); !('refused' in taken); taken = steps.undo('a', doc)) {
    doc = applied(doc, taken.change, LINES);
    undone++;
  }
  assert.equal(undone, KEPT_STEPS);
});
