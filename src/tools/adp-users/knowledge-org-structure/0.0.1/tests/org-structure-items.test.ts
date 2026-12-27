/* The units of an organization structure as Link lists and updates them (service/items/items.ts): each with the units
   above it as its path, and a new id carried to every unit under it and every line that names the old one. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { items } from '../service/items/items';
import type { OrgDocument } from '../document';
import { nth, present } from '../../../../../core/platform/present';

const DOC: OrgDocument = {
  units: [
    { id: 'acme', name: 'Acme', type: 'organization' },
    { id: 'eng', name: 'Engineering', type: 'department', parent: 'acme' },
    { id: 'ana', name: 'Ana', type: 'person', parent: 'eng' },
  ],
  lines: [{ id: 'l1', from: 'ana', to: 'eng', type: 'dotted' }],
};

test('an organization structure lists its units by id, with the units above each', () => {
  assert.deepEqual(
    items.items(DOC).map(one => [one.key, one.name, one.path]),
    [
      ['acme', 'Acme', []],
      ['eng', 'Engineering', ['Acme']],
      ['ana', 'Ana', ['Acme', 'Engineering']],
    ],
  );
});

test('a unit that takes a new id takes it in the units under it and in its lines too', () => {
  const updated = present(
    items.update(DOC, { key: 'eng', newId: 'engineering', name: 'R&D' }),
    "items.update(DOC, { key: 'eng', newId: 'engineering', nam...",
  );
  assert.deepEqual(updated.units[1], { id: 'engineering', name: 'R&D', type: 'department', parent: 'acme' });
  assert.equal(nth(updated.units, 2).parent, 'engineering');
  assert.equal(nth(updated.lines, 0).to, 'engineering');
  assert.equal(nth(DOC.units, 2).parent, 'eng');
  assert.equal(items.update(DOC, { key: 'none', name: 'X' }), undefined);
  assert.ok(!items.accepts('has space'));
});
