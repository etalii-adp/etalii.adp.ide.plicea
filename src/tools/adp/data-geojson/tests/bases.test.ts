/* The base layers of a map: the one that is chosen, and the tiles of a person's own, which are used only where their
   address can be. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BASES, baseOf, DEFAULT_BASE, OWN_BASE, ownTiles } from '../client/tools-bases';

test('a base layer that is chosen is one of the list, and anything else is the default', () => {
  assert.equal(baseOf('topo', { tiles: '', credit: '' }).id, 'topo');
  assert.equal(baseOf('nothing like it', { tiles: '', credit: '' }).id, DEFAULT_BASE);
  assert.equal(baseOf(undefined, { tiles: '', credit: '' }).id, DEFAULT_BASE);
  assert.equal(BASES.find(base => base.id === 'none')?.tile, undefined, 'no base layer asks for tiles');
  for (const base of BASES.filter(one => one.tile))
    assert.ok(base.credit?.text.includes('OpenStreetMap'), `${base.id} does not say whose the map is`);
});

test("tiles of a person's own are an https address with {z}, {x} and {y}; anything else leaves the default in place", () => {
  const tile = ownTiles(' https://tiles.example.org/{z}/{x}/{y}.png?key=1 ');
  assert.equal(tile?.(3, 4, 5), 'https://tiles.example.org/3/4/5.png?key=1');
  for (const wrong of [
    'http://tiles.example.org/{z}/{x}/{y}.png',
    'https://tiles.example.org/{z}/{x}.png',
    'javascript:alert(1)//{z}{x}{y}',
    'https://tiles.example.org/{z}/{x}/{y}.png" onerror="x',
  ])
    assert.equal(ownTiles(wrong), undefined, wrong);
  const own = baseOf(OWN_BASE, { tiles: 'https://t.example.org/{z}/{x}/{y}.png', credit: ' © Mine ' });
  assert.equal(own.id, OWN_BASE);
  assert.deepEqual(own.credit, { text: '© Mine' });
  assert.equal(baseOf(OWN_BASE, { tiles: 'nothing', credit: '' }).id, DEFAULT_BASE);
});
