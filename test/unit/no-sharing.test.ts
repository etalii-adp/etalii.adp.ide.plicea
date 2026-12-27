/* A page without collaborate (etalii.adp spec 113, FR-023, PP-3): where no part the page was given shares documents,
   no tool is offered Collaborate, the capability says the page shares nothing, no item is shared, and Undo and a
   change of the host are the project's own; nothing of it is an error. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import './no-page';
import { sharing } from '../../src/core/client/common/ide/sharing';
import { pagePortal, says, type Portal } from '../../src/core/client/common/ide/portal';
import type { Item, PageSharing } from '../../src/core/client/common/tool/kit';
import { standIn } from '../support/stand-in';

const item = { id: 'n', name: 'Notes', kind: 'scribbles' } as unknown as Item;

test('a page given no part that shares offers no Collaborate and shares nothing', async () => {
  says({ parts: [] } as unknown as Portal);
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
  const given = { sharedBy: () => 3 } as unknown as PageSharing;
  says({ parts: [{}, { sharing: given }] } as unknown as Portal);
  assert.equal(sharing(), given);
  assert.equal(sharing().sharedBy(item), 3);
});
