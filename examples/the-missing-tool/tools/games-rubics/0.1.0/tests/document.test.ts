/* The document: what a change makes of it, how it is written, what is found wrong with it, and what the agent does. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nth } from '../../../../../core/platform/present';
import { form } from '../disk/disk';
import { emptyDocument, type ToolDocument } from '../document';
import { isSolved, SOLVED, turned } from '../model/cube';
import { courseOf, cubeNow, goTo, keepFirst, paint, scrambleWith, settle, solvedNow, turnBy } from '../model/edits';
import { findingsOf, readsDocument } from '../model/findings';
import { turnsOf } from '../model/turns';
import { agent } from '../service/agent/agent';

const mixed = (): ToolDocument => {
  const doc = emptyDocument();
  scrambleWith(doc, turnsOf("R U2 F' L D B2 R' U"));
  return doc;
};
test('the solution is gone through, and a turn by hand goes on from there', () => {
  const doc = mixed();
  goTo(doc, 10);
  const cube = cubeNow(doc);
  turnBy(doc, ['R']);
  assert.equal(doc.solution, 0);
  assert.deepEqual(cubeNow(doc), turned(cube, ['R']));
  goTo(doc, 9999);
  assert.ok(solvedNow(doc));
});
test('it can be cut off at any turn, as where a person stops', () => {
  const doc = mixed();
  goTo(doc, 30);
  const { all } = courseOf(doc);
  for (const count of [35, 20, 5, 0]) {
    keepFirst(doc, count);
    assert.deepEqual(courseOf(doc).all, all.slice(0, count));
  }
  const other = mixed();
  settle(other, all);
  assert.deepEqual(courseOf(other).all, all);
});
test('it is written as text a person can read and type in, and read again', () => {
  const doc = mixed();
  const text = String(form.text.write(doc));
  assert.match(text, /scramble: .*R U2 F' L D B2 R' U/);
  assert.deepEqual(form.text.read(text), doc);
});
test('what is wrong is said', () => {
  assert.deepEqual(findingsOf(mixed()), []);
  assert.match(nth(findingsOf({ ...mixed(), turns: 'R Q' }), 0), /"Q" is no turn/);
  const painted = emptyDocument();
  paint(painted, 0, 'R');
  assert.match(nth(findingsOf(painted), 0), /nine of each color/);
  assert.equal(readsDocument(mixed()), undefined);
  assert.notEqual(readsDocument({ turns: 3 }), undefined);
});
test('the agent scrambles, explains and solves', () => {
  const by = (name: string) => agent.functions.find(one => one.name.endsWith(name));
  const scrambled = by('scramble')?.run(emptyDocument(), { turns: "R U R' U'" }) as { document: ToolDocument };
  assert.equal(isSolved(cubeNow(scrambled.document)), false);
  assert.match((by('explain_step')?.run(scrambled.document, {}) as { said: string }).said, /Why it works/);
  const solved = by('solve')?.run(scrambled.document, {}) as { document: ToolDocument };
  assert.ok(isSolved(cubeNow(solved.document)));
  assert.notDeepEqual(cubeNow(scrambled.document), SOLVED);
});
