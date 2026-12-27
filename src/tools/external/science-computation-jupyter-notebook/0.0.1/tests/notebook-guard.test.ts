/* An edit the notebook format would refuse is refused (etalii.adp spec 123, FR-013, T025): the editor's changes pass
   through guarded (client/shared.ts), which answers the text an edit makes, or refuses it with the format's reason where
   the notebook would be refused afterwards for something it was not refused for before. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { guarded } from '../client/shared';

const notebook = (id: string, extra = ''): string =>
  JSON.stringify(
    {
      cells: [{ cell_type: 'markdown', id, metadata: {}, source: ['# A notebook'] }],
      metadata: extra ? { title: extra } : {},
      nbformat: 4,
      nbformat_minor: 5,
    },
    null,
    1,
  ) + '\n';

test('an edit that leaves the notebook as the format allows it is made', () => {
  const before = notebook('intro');
  const after = notebook('summary');
  assert.equal(guarded(before, after), after);
});

test('an edit that the format would refuse is refused, with its reason', () => {
  /* a cell id holds letters, digits, - and _ alone, of 1 to 64 */
  assert.throws(() => guarded(notebook('intro'), notebook('not an id!')), /The notebook format refuses that/);
  assert.throws(() => guarded(notebook('intro'), '{ "cells": ['), /The notebook format refuses that/);
});

test('a notebook that is wrong already may be changed in another place, and put right', () => {
  const wrong = notebook('not an id!');
  const elsewhere = notebook('not an id!', 'A title');
  assert.equal(guarded(wrong, elsewhere), elsewhere);
  assert.equal(guarded(wrong, notebook('intro')), notebook('intro'));
});
