/* What a document of Switching plan does: it is read back as it was written, its changes, its faults and the agent's functions. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { form } from '../disk/disk';
import { newExampleFile } from '../disk/starter';
import { emptyDocument } from '../document';
import { addStep, moveStep, removeStep, setStep } from '../model/edits';
import { findingsOf, readsDocument } from '../model/findings';
import { agent } from '../service/agent/agent';

test('what a new one starts with is read back as it was written, and nothing is wrong with it', () => {
  const doc = newExampleFile('Example');
  assert.deepEqual(form.text.read(form.text.write(doc)), doc);
  assert.equal(readsDocument(doc), undefined);
  assert.deepEqual(findingsOf(doc), []);
});

test('steps are added, changed, moved and removed', () => {
  const doc = emptyDocument();
  const one = addStep(doc, 'One');
  const two = addStep(doc, 'Two', 'The second');
  setStep(doc, one.id, { name: 'First', about: 'Now the first' });
  assert.equal(doc.steps[0]?.about, 'Now the first');
  moveStep(doc, two.id, 0);
  assert.deepEqual(
    doc.steps.map(step => step.name),
    ['Two', 'First'],
  );
  removeStep(doc, two.id);
  assert.deepEqual(
    doc.steps.map(step => step.name),
    ['First'],
  );
});

test('two steps with one id are a fault', () => {
  const doc = emptyDocument();
  addStep(doc, 'One', '', '', 'same');
  addStep(doc, 'Two', '', '', 'same');
  assert.equal(findingsOf(doc).length, 1);
});

test('a step that is done before one that comes first is a fault', () => {
  const doc = emptyDocument();
  addStep(doc, 'Open the breaker');
  const lock = addStep(doc, 'Lock the breaker');
  setStep(doc, lock.id, { done: true });
  assert.deepEqual(findingsOf(doc), ['"Lock the breaker" is done before a step that comes first.']);
  setStep(doc, doc.steps[0]?.id ?? '', { done: true });
  assert.deepEqual(findingsOf(doc), []);
});

test('the agent adds a step, and is told what is there', () => {
  const add = agent.functions.find(one => one.name === 'add_step');
  const done = add?.run(emptyDocument(), { name: 'By the agent' });
  assert.ok(done?.document);
  assert.match(agent.describe(done.document), /By the agent/);
});
