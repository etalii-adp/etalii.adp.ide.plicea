/* The base layers of a map: the one that is chosen, and the tiles of a person's own, which are used only where their
   address can be. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BASE_IDS,
  BASES,
  baseOf,
  DEFAULT_BASE,
  OWN_BASE,
  ownTiles,
} from '../../../../libraries/library-geo/0.0.1/public';
import type { ToolHost } from '../../../../../core/client/portal/tool/kit';
import { baseChoice, baseFor, baseWrong } from '../client/bases';
import { standIn } from '../../../../../../test/support/stand-in';

test('a base layer that is chosen is one of the list, and anything else is the default', () => {
  assert.equal(baseOf('topo', { tiles: '', credit: '' }).id, 'topo');
  assert.equal(baseOf('nothing like it', { tiles: '', credit: '' }).id, DEFAULT_BASE);
  assert.equal(baseOf(undefined, { tiles: '', credit: '' }).id, DEFAULT_BASE);
  assert.equal(BASES.find(base => base.id === 'none')?.tile, undefined, 'no base layer asks for tiles');
  for (const base of BASES.filter(one => one.tile)) {
    assert.ok(base.credit?.text.includes('OpenStreetMap'), `${base.id} does not say whose the map is`);
  }
});

test("tiles of a person's own are an https address with {z}, {x} and {y}; anything else leaves the default in place", () => {
  const tile = ownTiles(' https://tiles.example.org/{z}/{x}/{y}.png?key=1 ');
  assert.equal(tile?.(3, 4, 5), 'https://tiles.example.org/3/4/5.png?key=1');
  for (const wrong of [
    'http://tiles.example.org/{z}/{x}/{y}.png',
    'https://tiles.example.org/{z}/{x}.png',
    'javascript:alert(1)//{z}{x}{y}',
    'https://tiles.example.org/{z}/{x}/{y}.png" onerror="x',
  ]) {
    assert.equal(ownTiles(wrong), undefined, wrong);
  }
  const own = baseOf(OWN_BASE, { tiles: 'https://t.example.org/{z}/{x}/{y}.png', credit: ' © Mine ' });
  assert.equal(own.id, OWN_BASE);
  assert.deepEqual(own.credit, { text: '© Mine' });
  assert.equal(baseOf(OWN_BASE, { tiles: 'nothing', credit: '' }).id, DEFAULT_BASE);
});

/* a host whose Settings, Maps say these */
const hostSaying = (settings: Record<string, string>): ToolHost =>
  standIn<ToolHost>({ settings: { setting: (_kind: string, key: string) => settings[key] } });

test("a map's own base layer shows in place of the Settings', and one it cannot show is a warning, never a silent default", () => {
  const host = hostSaying({ base: 'topo' });
  assert.equal(baseFor(host).id, 'topo', 'without a choice of its own a map shows what the Settings say');
  assert.equal(baseFor(host, 'humanitarian').id, 'humanitarian', 'its own choice wins');
  assert.equal(baseWrong(host, 'humanitarian'), undefined);
  assert.equal(baseWrong(host), undefined);
  assert.equal(baseFor(host, 'satellite').id, 'topo', 'a layer that is not there shows what the Settings say');
  assert.match(baseWrong(host, 'satellite') ?? '', /"satellite".*shows OpenTopoMap, as the Settings say/);
  assert.equal(baseFor(host, OWN_BASE).id, 'topo', 'own tiles without an address show what the Settings say');
  assert.match(baseWrong(host, OWN_BASE) ?? '', /your own tiles.*name no https address/);
  const own = hostSaying({ tiles: 'https://t.example.org/{z}/{x}/{y}.png' });
  assert.equal(baseFor(own, OWN_BASE).id, OWN_BASE);
  assert.equal(baseWrong(own, OWN_BASE), undefined);
});

test('the row of the Properties offers what the Settings say, every base layer and own tiles, and keeps an unknown one listed', () => {
  const host = hostSaying({});
  let chosen: string | undefined = 'x';
  const row = baseChoice(host, undefined, id => (chosen = id), false);
  assert.equal(row.field, '');
  assert.deepEqual(
    row.options?.map(([id]) => id),
    ['', ...BASE_IDS],
  );
  assert.match(row.options[0]?.[1] ?? '', /As the Settings say \(OpenStreetMap\)/);
  row.set('topo');
  assert.equal(chosen, 'topo');
  row.set('');
  assert.equal(chosen, undefined, 'choosing what the Settings say forgets the choice');
  const odd = baseChoice(
    host,
    'satellite',
    () => {
      /* not needed here */
    },
    true,
  );
  assert.equal(odd.field, 'satellite');
  assert.equal(odd.options?.at(-1)?.[0], 'satellite');
  assert.equal(odd.lock, true);
});

test('the base layer a setting of before 2027 names by its former id is the one it is called now', () => {
  assert.equal(baseOf('osm-colours', { tiles: '', credit: '' }).id, 'osm-colors');
});
