/* The forms on disk and the readers of the tools that can be taken away, as a page has them (etalii.adp spec 116,
   part I, src/core/client/common/tools-given.ts): there once a document of their kind is first read, and not before;
   the form of the tool that reads files that name no kind is there from the start. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PAGE_READS } from '../../src/core/client/common/tools-given';
import { formsReady, readDocument, writeDocument } from '../../src/core/disk/document';
import { tool as scribbles } from '../../src/tools/adp-users/knowledge-scribbles/tool';
import { kind as causalLoop } from '../../src/tools/adp-users/knowledge-causal-loop/kind';

test('a form and a reader come the first time a document of their kind is read', async () => {
  const identity = { header: [], kind: 'adp/knowledge-scribbles@0.0.1', id: 'a1', name: 'Sketch' };
  const text = scribbles.form.write(identity as never, scribbles.starter() as never);
  /* before: the file is read as one that names no kind a form here reads, by the form of the table */
  const before = readDocument(text);
  const started = scribbles.starter();
  assert.ok('error' in before || JSON.stringify(before.document) !== JSON.stringify(started), JSON.stringify(before));
  assert.equal(causalLoop.name in PAGE_READS, false);
  const waiting = formsReady(['adp/knowledge-scribbles@0.0.1', 'adp/knowledge-causal-loop@0.0.1']);
  assert.ok(waiting);
  await waiting;
  const after = readDocument(text);
  assert.ok(!('error' in after), JSON.stringify(after));
  assert.equal(after.identity.kind, identity.kind);
  assert.deepEqual(after.document, started);
  assert.equal(writeDocument(after.identity, after.document), text);
  assert.ok(PAGE_READS[causalLoop.name]);
  /* once here, nothing is waited for */
  assert.equal(formsReady(['adp/knowledge-scribbles@0.0.1']), undefined);
});
