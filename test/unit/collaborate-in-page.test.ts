/* A write for a collaboration in the storage in the page (spec 102, research R8): it is written as any other and kept
   as no step of the history. The history in the page takes the whole project back to a picture, which would take the
   shared document back with it, so the steps before it are sealed, as after a commit. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Storage, type Item } from '../../src/storage';
import { example } from '../../src/storage/backends/_example';
import { memory } from '../../src/storage/backends/memory';
import type { ScribblesDocument } from '../../src/storage/documents';
import { soon } from './support';

async function opened() {
  const storage = new Storage(memory(example));
  await Promise.all([storage.catalogue.load(), storage.identity.load(), storage.projects.load()]);
  const atlas = storage.projects.list.find(one => one.name === 'Atlas Platform');
  assert.ok(atlas);
  const project = await storage.open(atlas.id);
  const found = await project.solution.revealPath('ingestion/smart-meter-data-flow.adp');
  assert.ok(found);
  for (let tries = 0; project.content.doc(found) == null && tries < 100; tries++) await soon();
  return { project, item: found as Item };
}

test('a write for a collaboration is written, keeps no step, and seals the steps before it', async () => {
  const { project, item } = await opened();
  const held = (): ScribblesDocument => project.content.doc<ScribblesDocument>(item) as ScribblesDocument;
  const before = held().objects.length;
  await project.content.write(item, { objects: held().objects.slice(1) });
  await soon();
  assert.ok(project.history.undoLabel);
  await project.content.write(item, { objects: held().objects.slice(1) }, undefined, true);
  await soon();
  assert.equal(held().objects.length, before - 2);
  assert.equal(project.history.undoLabel, '');
});
