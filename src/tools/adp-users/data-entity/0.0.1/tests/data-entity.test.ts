/* An entity type: what the Properties say of it, and what its designer changes in the document of its model. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../../../../../../test/support/no-page';
import { standIn } from '../../../../../../test/support/stand-in';
import type { Item } from '../../../../../core/client/portal/tool/kit';
import { properties } from '../client/properties';

test('the Properties say the model it is in, how many attributes it has and where it is defined', () => {
  assert.equal(properties(standIn<Item>({ id: 'alone' })), false);
  const parent = standIn<Item>({ name: 'Metering' });
  assert.deepEqual(properties(standIn<Item>({ parent, attributes: ['id: text'] })), [
    'Entity type',
    [
      ['Model', 'Metering'],
      ['Attributes', '1'],
    ],
  ]);
  assert.deepEqual(properties(standIn<Item>({ parent, definedIn: 'Network' })), [
    'Entity type',
    [
      ['Model', 'Metering'],
      ['Attributes', '0'],
      ['Defined in', 'Network'],
    ],
  ]);
});
