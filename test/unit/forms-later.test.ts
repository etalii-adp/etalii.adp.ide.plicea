/* The forms on disk and the readers of the tools that can be taken away, as a page has them (etalii.adp spec 116,
   part I, src/core/client/portal/tools-given.ts): there once a document of their kind is first read, and not before;
   the form of the tool that reads files that name no kind comes with the first form a page asks for. No tool is named
   here, so that
   any of them can be taken away (test/tools/removable.mjs). */
import { nth, present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../support/page-tools';
import { PAGE_READS } from '../../src/core/client/portal/tools-given';
import { formsReady, readDocument, writeDocument } from '../../src/core/loader/documents';
import { PAGE_TOOLS } from '../../src/core/loader/client/page-tools';

const FIRST_FORMS = PAGE_TOOLS.forms;
const LATER = PAGE_TOOLS.later;
const unnamedOf = (): string | undefined => PAGE_TOOLS.unnamed;

test('a form and a reader come the first time a document of their kind is read', async () => {
  const UNNAMED = unnamedOf();
  const later = [...LATER.entries()];
  assert.ok(later.length, 'no tool of the user portal comes later');
  /* what each brings, by its type */
  const brought = await Promise.all(later.map(async ([type, [name, load]]) => ({ type, name, ...(await load()) })));
  const withForm = brought.filter(one => one.form);
  const withReads = brought.filter(one => one.reads);
  assert.ok(withForm.length && withReads.length, 'no later tool brings a form and none a reader');
  /* before: none of their forms or readers is here, not even the form of files that name no kind */
  for (const one of later) {
    assert.equal(one[0] in FIRST_FORMS, false, `${one[0]} came at once`);
  }
  for (const one of withReads) {
    assert.equal(one.name in PAGE_READS, false, `${one.name} reads at once`);
  }
  /* one whose own document does not hold a name, which an .adp says of itself: a file with an ending of its own, as
     the Tool builder's, is never written with what an .adp says */
  const type =
    withForm.find(one => one.type !== UNNAMED && !Object.keys(one.form?.empty() ?? {}).includes('name'))?.type ??
    nth(withForm, 0).type;
  const brings = present(
    withForm.find(one => one.type === type),
    'withForm.find(one => one.type === type)',
  );
  const identity = { header: [], kind: `${type}@0.0.1`, id: 'a1', name: 'One' };
  const text = present(brings.form, 'brings.form').write(identity, present(brings.form, 'brings.form').empty());
  const before = readDocument(text);

  /* asking for one form brings the form of files that name no kind with it */
  const first = formsReady([`${type}@0.0.1`]);
  assert.ok(first);
  await first;
  if (UNNAMED) {
    assert.ok(FIRST_FORMS[UNNAMED], 'the form of files that name no kind did not come with the first form');
  }
  const waiting = formsReady(later.map(([one]) => `${one}@0.0.1`));
  if (later.length > 2) {
    assert.ok(waiting);
  }
  await waiting;
  for (const one of withForm) {
    assert.ok(FIRST_FORMS[one.type], `${one.type} has no form after it came`);
  }
  for (const one of withReads) {
    assert.ok(PAGE_READS[one.name], `${one.name} has no reader after it came`);
  }
  const after = readDocument(text);
  assert.ok(!('error' in after), JSON.stringify(after));
  assert.equal(after.identity.kind, identity.kind);
  assert.equal(writeDocument(after.identity, after.document), text);
  /* before, it was read by another form, or not at all */
  assert.ok(
    'error' in before || JSON.stringify(before.document) !== JSON.stringify(after.document),
    JSON.stringify(before),
  );
  /* once here, nothing is waited for */
  assert.equal(formsReady([`${type}@0.0.1`]), undefined);
});
