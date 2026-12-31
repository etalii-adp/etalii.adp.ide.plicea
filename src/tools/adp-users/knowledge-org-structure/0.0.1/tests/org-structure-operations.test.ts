/* What a person does to an organization structure (format/operations.ts) and how it is laid out (client/layout.ts):
   units composed under each other, moved, taken away with or without what is under them, the lines beside the
   hierarchy, what is wrong with a chart, and an org chart in which no two units overlap. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { OrgDocument } from '../document';
import {
  addBelow,
  addBeside,
  childrenOf,
  moveAmong,
  moveUnder,
  removeElements,
  removeUnit,
  topsOf,
  treeOf,
  under,
  unitOf,
  whyNotUnder,
} from '../format/operations';
import { addLine, findingsOf, foldAll, toggleFold, whyNotLine } from '../format/folds-lines-and-findings';
import { BOX, laidOut } from '../client/layout';
import { newExampleFile } from '../disk/starter';
import { walked } from '../client/drawn-org-chart';
import { leading, nth, present } from '../../../../../core/platform/present';

const chart = (): OrgDocument => ({
  units: [
    { id: 'acme', name: 'Acme', type: 'organization' },
    { id: 'eng', name: 'Engineering', type: 'department', parent: 'acme' },
    { id: 'ops', name: 'Operations', type: 'department', parent: 'acme' },
    { id: 'web', name: 'Web team', type: 'team', parent: 'eng' },
    { id: 'ana', name: 'Ana', type: 'person', parent: 'web', role: 'Engineer' },
    { id: 'board', name: 'Security board', type: 'committee' },
  ],
  lines: [{ id: 'm1', from: 'ana', to: 'board', type: 'member' }],
});
const names = (doc: OrgDocument, places: number[]): string[] => places.map(at => nth(doc.units, at).name);

test('units make a hierarchy: what is at the top, under each and above each', () => {
  const doc = chart();
  assert.deepEqual(names(doc, topsOf(doc)), ['Acme', 'Security board']);
  assert.deepEqual(names(doc, childrenOf(doc, 0)), ['Engineering', 'Operations']);
  assert.deepEqual(names(doc, under(doc, 0)), ['Engineering', 'Web team', 'Ana', 'Operations']);
  assert.deepEqual(findingsOf(doc), []);
  assert.deepEqual(findingsOf(newExampleFile('Acme')), []);
});

test('Tab adds a unit of the type below, Enter one of its own type beside it, right after it', () => {
  const doc = chart();
  const below = addBelow(doc, 1);
  assert.equal(nth(doc.units, Number(below.slice(2))).type, 'team');
  assert.equal(nth(doc.units, Number(below.slice(2))).parent, 'eng');
  const beside = addBeside(doc, 1);
  assert.equal(beside, 'u.2');
  assert.deepEqual(names(doc, childrenOf(doc, 0)), ['Engineering', 'New department', 'Operations']);
  const top = addBeside(doc, unitOf(doc, 'board'), 'project');
  assert.equal(nth(doc.units, Number(top.slice(2))).parent, undefined);
});

test('a unit goes under another with what is under it, never under itself or what is under it, and moves among those beside it', () => {
  const doc = chart();
  assert.match(whyNotUnder(doc, 1, 3) ?? '', /belongs to it/);
  assert.match(whyNotUnder(doc, 1, 1) ?? '', /itself/);
  assert.equal(moveUnder(doc, 1, 3), '');
  const moved = moveUnder(doc, unitOf(doc, 'web'), unitOf(doc, 'ops'));
  assert.equal(nth(doc.units, Number(moved.slice(2))).id, 'web');
  assert.deepEqual(names(doc, under(doc, unitOf(doc, 'ops'))), ['Web team', 'Ana']);
  const left = moveAmong(doc, unitOf(doc, 'ops'), -1);
  assert.deepEqual(names(doc, childrenOf(doc, unitOf(doc, 'acme'))), ['Operations', 'Engineering']);
  assert.equal(nth(doc.units, Number(left.slice(2))).id, 'ops');
  moveUnder(doc, unitOf(doc, 'ops'), undefined);
  assert.deepEqual(names(doc, topsOf(doc)), ['Acme', 'Security board', 'Operations']);
});

test('a unit is taken away with what is under it and their lines, or alone, what was under it going up', () => {
  const alone = chart();
  removeUnit(alone, unitOf(alone, 'web'), true);
  assert.equal(nth(alone.units, unitOf(alone, 'ana')).parent, 'eng');
  assert.equal(alone.lines.length, 1);
  const all = chart();
  removeElements(all, ['u.1']);
  assert.deepEqual(
    all.units.map(unit => unit.id),
    ['acme', 'ops', 'board'],
  );
  assert.deepEqual(all.lines, []);
});

test('lines beside the hierarchy: one of a type between two units, never a unit with itself', () => {
  const doc = chart();
  assert.match(whyNotLine(doc, 'ana', 'board', 'member') ?? '', /already/);
  assert.equal(whyNotLine(doc, 'ana', 'board', 'dotted'), null);
  assert.match(whyNotLine(doc, 'ana', 'ana', 'dotted') ?? '', /itself/);
  assert.equal(addLine(doc, unitOf(doc, 'ana'), unitOf(doc, 'ops'), 'dotted', ' advises '), 'l.1');
  assert.deepEqual(doc.lines[1], {
    id: nth(doc.lines, 1).id,
    from: 'ana',
    to: 'ops',
    type: 'dotted',
    label: 'advises',
  });
});

test('what is wrong: a unit under one that is not there, units in a loop, and a line to nothing; each still drawn', () => {
  const doc = chart();
  nth(doc.units, 2).parent = 'gone';
  nth(doc.units, 0).parent = 'web';
  doc.lines.push({ id: 'x', from: 'ana', to: 'nobody', type: 'works-with' });
  assert.deepEqual(
    findingsOf(doc).map(finding => [finding.code, finding.element]),
    [
      ['org.dangling-parent', 'u.2'],
      ['org.loop', 'u.0'],
      ['org.dangling-line', 'l.1'],
    ],
  );
  /* the first of the loop is at the top, and the rest under it as they name each other */
  const tree = treeOf(doc);
  assert.deepEqual(names(doc, tree.tops), ['Acme', 'Operations', 'Security board']);
  assert.equal(laidOut(doc).boxes.length, doc.units.length);
});

test('the chart is laid out with no two units overlapping, many units without units under them stacked, and hidden ones counted', () => {
  const doc = chart();
  for (let i = 0; i < 5; i++) {
    addBelow(doc, unitOf(doc, 'ops'), 'person');
  }
  const laid = laidOut(doc);
  assert.equal(laid.boxes.length, doc.units.length);
  for (const one of laid.boxes) {
    for (const other of laid.boxes) {
      if (one !== other) {
        assert.ok(
          one.x + BOX.width <= other.x ||
            other.x + BOX.width <= one.x ||
            one.y + BOX.height <= other.y ||
            other.y + BOX.height <= one.y,
          `${nth(doc.units, one.at).name} overlaps ${nth(doc.units, other.at).name}`,
        );
      }
    }
  }
  /* the five people of Operations are stacked: one above the other, all at one x */
  const people = childrenOf(doc, unitOf(doc, 'ops')).map(at => present(laid.byUnit.get(at), 'laid.byUnit.get(at)'));
  assert.equal(new Set(people.map(box => box.x)).size, 1);
  assert.ok(people.every((box, i) => !i || box.y > nth(people, i - 1).y));
  /* a unit at the top is centered over what is under it */
  const acme = present(laid.byUnit.get(0), 'laid.byUnit.get(0)');
  const [eng, ops] = leading(
    childrenOf(doc, 0).map(at => present(laid.byUnit.get(at), 'laid.byUnit.get(at)')),
    2,
  );
  assert.ok(acme.x > eng.x && acme.x < ops.x);
  toggleFold(doc, unitOf(doc, 'ops'));
  const folded = laidOut(doc);
  assert.equal(present(folded.byUnit.get(unitOf(doc, 'ops')), "folded.byUnit.get(unitOf(doc, 'ops'))").hidden, 5);
  assert.equal(folded.boxes.length, doc.units.length - 5);
  foldAll(doc, false);
  assert.ok(doc.units.every(unit => !unit.folded));
});

test('the arrows walk the chart: up to what it belongs to, down to the first under it, and to either side', () => {
  const doc = chart();
  assert.equal(walked(doc, 1, 'ArrowUp'), 0);
  assert.equal(walked(doc, 0, 'ArrowDown'), 1);
  assert.equal(walked(doc, 1, 'ArrowRight'), 2);
  assert.equal(walked(doc, 2, 'ArrowRight'), -1);
  assert.equal(walked(doc, 0, 'ArrowRight'), unitOf(doc, 'board'));
});
