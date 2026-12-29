/* A page without collaborate (etalii.adp spec 113, FR-023, PP-3): where no part the page was given shares documents,
   no tool is offered Collaborate, the capability says the page shares nothing, no item is shared, and Undo and a
   change of the host are the project's own; nothing of it is an error. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import './no-page';
import { sharing } from '../../src/core/client/portal/ide/sharing';
import { pagePortal, says, type Portal } from '../../src/core/client/portal/ide/window/portal';
import type { Item, PageSharing } from '../../src/core/client/portal/tool/kit';
import { standIn } from '../support/stand-in';

const item = standIn<Item>({ id: 'n', name: 'Notes', kind: 'knowledge-scribbles' });

test('a page given no part that shares offers no Collaborate and shares nothing', async () => {
  says(standIn<Portal>({ parts: [] }));
  /* what host.collaboration answers where the page is no shared view (tool-host.ts) */
  const collaborate = pagePortal().collaborate ?? sharing().collaborate;
  assert.equal(collaborate.offer(item), null, 'no Collaborate entry');
  assert.equal(collaborate.presence(item), null);
  assert.doesNotThrow(() => {
    collaborate.report(item, standIn({ kind: 'idle' }));
  });
  assert.doesNotThrow(() => {
    collaborate.watch(item, () => undefined)();
  });
  assert.equal(sharing().sharedBy(item), 0);
  assert.equal(sharing().shares(item), false);
  assert.equal(sharing().undo(item, false), undefined, 'Undo is the project’s');
  assert.equal(sharing().labels(item), undefined);
  assert.equal(await sharing().changed(item, {}, 'Change'), false, 'a change is written as any other');
  assert.doesNotThrow(() => {
    sharing().stopAll();
  });
});

test('a page given a part that shares asks that part', () => {
  const given = standIn<PageSharing>({ sharedBy: () => 3 });
  says(standIn<Portal>({ parts: [{}, { sharing: given }] }));
  assert.equal(sharing(), given);
  assert.equal(sharing().sharedBy(item), 3);
});
