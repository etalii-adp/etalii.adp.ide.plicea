/* The elements of an SVG drawing as Link and search list them: under the groups they are in, by their ids, and one
   without an id gets one that what refers to it follows. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { items } from '../service/items/items';

const TEXT =
  '<svg xmlns="http://www.w3.org/2000/svg"><defs><path id="p"/></defs><g id="house"><title>House</title><rect id="door"/><text>Home</text></g><use href="#door"/></svg>';

test('what is drawn is listed under its groups, and what is only defined is not', () => {
  assert.deepEqual(
    items.items(TEXT).map(({ key, id, name, path }) => [key, id, name, path]),
    [
      ['house', 'house', 'House', []],
      ['door', 'door', 'door', ['House']],
      ['@1.2', undefined, 'Home', ['House']],
      ['@2', undefined, 'Copy', []],
    ],
  );
  assert.deepEqual(items.items('<svg'), []);
});

test('an element gets the id it is linked by, and the name it is given elsewhere', () => {
  assert.equal(items.update(TEXT, { key: '@1.2', newId: 'a1' }), TEXT.replace('<text>', '<text id="a1">'));
  const door = items.update(TEXT, { key: 'door', newId: 'gate', name: 'Gate' }) ?? '';
  assert.match(door, /<rect id="gate"><title>Gate<\/title><\/rect>/);
  assert.match(door, /href="#gate"/);
  assert.equal(items.update(TEXT, { key: 'nobody', name: 'x' }), undefined);
  assert.equal(items.accepts?.('a1'), true);
  assert.equal(items.accepts?.('1 a'), false);
});
