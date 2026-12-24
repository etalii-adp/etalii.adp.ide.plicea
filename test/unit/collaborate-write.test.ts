/* A write for a collaboration on the program's service (spec 102, research R8; etalii.adp spec 109, T036): it is
   written as any other and is no step of the history, so Undo still names the step before it. */
import '../support/with-test-tools';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Item } from '../../src/core/storage';
import type { TestNoteDocument } from '../support/tools/test-note/0.0.1/document';
import { NOTES, withNotes } from '../support/stores';
import { soon } from './support';

const server = await withNotes();

async function opened() {
  const { storage } = await server.storage();
  const atlas = storage.projects.list.find(one => one.name === 'Atlas Platform');
  assert.ok(atlas);
  const project = await storage.open(atlas.id);
  const found = await project.solution.revealPath(NOTES.slice('atlas-platform/'.length));
  assert.ok(found);
  for (let tries = 0; project.content.doc(found) == null && tries < 100; tries++) {
    await soon();
  }
  return { project, item: found as Item };
}

test('a write for a collaboration is written and keeps no step', async () => {
  const { project, item } = await opened();
  const held = (): TestNoteDocument => project.content.doc<TestNoteDocument>(item) as TestNoteDocument;
  const before = held().objects.length;
  await project.content.write(item, { objects: held().objects.slice(1) });
  await soon();
  const step = project.history.undoLabel;
  assert.ok(step);
  await project.content.write(item, { objects: held().objects.slice(1) }, undefined, true);
  await soon();
  assert.equal(held().objects.length, before - 2);
  assert.equal(project.history.undoLabel, step);
});
