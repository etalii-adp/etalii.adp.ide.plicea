/* The parts of a symbol code (codes.ts) and what mil-sym-ts knows of the symbols of a scheme (client/lookups.ts): each
   part read and written in its place, and every symbol a tool can place in its group, with its geometry. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { letterParts, numericParts, partOf, withPart } from '../public';
import {
  countryChoices,
  entityChoices,
  functionChoices,
  modifierChoices,
  symbolCatalogue,
  symbolKnown,
} from '../client/public';
import { namedSymbols } from '../public';
import { present } from '../../../../../core/platform/present';

const part = (parts: ReturnType<typeof letterParts>, id: string) =>
  present(
    parts.find(one => one.id === id),
    'parts.find(one => one.id === id)',
  );

test('each part of a letter code is read and written in its place', () => {
  const code = 'SFGPUCI---AENL-';
  const parts = letterParts(code);
  assert.deepEqual(
    parts.map(one => one.label),
    [
      'Coding scheme',
      'Affiliation',
      'Battle dimension',
      'Status',
      'Function ID',
      'Symbol modifier',
      'Echelon',
      'Country code',
      'Order of battle',
    ],
  );
  assert.equal(partOf(code, part(parts, 'function')), 'UCI---');
  assert.equal(partOf(code, part(parts, 'country')), 'NL');
  assert.equal(withPart(code, part(parts, 'affiliation'), 'H', true), 'SHGPUCI---AENL-');
  assert.equal(withPart(code, part(parts, 'echelon'), 'F', true), 'SFGPUCI---AFNL-');
  assert.equal(withPart(code, part(parts, 'order'), 'G', true), 'SFGPUCI---AENLG');
  /* mobility after M, and a tactical graphic has no symbol modifier */
  assert.equal(part(letterParts('SFGPEVAA--MO---'), 'echelon').label, 'Mobility');
  assert.equal(
    letterParts('GFGPGLB--------').some(one => one.id === 'modifier'),
    false,
  );
  assert.ok(
    present(part(parts, 'country').options, "part(parts, 'country').options").some(
      ([value, name]) => value === 'NL' && name.includes('Netherlands'),
    ),
  );
});

test('each part of a numeric code is read and written in its place, the country lengthening it', () => {
  const code = '10031000141211000000';
  const parts = numericParts();
  const of = (id: string) =>
    present(
      parts.find(one => one.id === id),
      'parts.find(one => one.id === id)',
    );
  assert.equal(partOf(code, of('amplifier')), '14');
  assert.equal(partOf(code, of('entity')), '121100');
  assert.equal(withPart(code, of('identity'), '6', false), '10061000141211000000');
  assert.equal(withPart(code, of('country'), '528', false), '100310001412110000000000000528');
  assert.equal(withPart('100310001412110000000000000528', of('country'), '000', false), code);
});

test('every symbol of APP-6B and APP-6D is in its group, with its geometry and the places it takes', async () => {
  const letters = await symbolCatalogue('app6b');
  const digits = await symbolCatalogue('app6d');
  assert.ok(letters.length > 1500, `${letters.length} letter codes`);
  assert.ok(digits.length > 1500, `${digits.length} numeric codes`);
  const groups = new Set(letters.map(one => one.group));
  for (const group of [
    'Land units',
    'Land equipment',
    'Installations',
    'Air',
    'Sea surface',
    'METOC',
    'Emergency management',
  ]) {
    assert.ok(groups.has(group), group);
  }
  const boundary = letters.find(one => one.code === 'GFGPGLB--------');
  assert.deepEqual([boundary?.name, boundary?.geometry, boundary?.min], ['Boundary', 'line', 2]);
  assert.equal(letters.find(one => one.code === 'SFGPUCI--------')?.geometry, 'point');
  assert.ok(new Set(digits.map(one => one.group)).has('Tactical graphics (control measures)'));
});

test('the parts that depend on the symbols are looked up in mil-sym-ts, and a code it does not know is said to be so', async () => {
  assert.ok((await functionChoices('S', 'G')).some(([fn, name]) => fn === 'UCI---' && name.includes('Infantry')));
  assert.ok((await entityChoices('app6d', '10')).some(([entity]) => entity === '121100'));
  assert.ok((await modifierChoices('app6d', '10', 1)).length > 10);
  assert.ok((await countryChoices()).some(([digits, name]) => digits === '528' && name.includes('NLD')));
  assert.equal(await symbolKnown('app6b', 'SFGPUCI--------'), true);
  assert.equal(await symbolKnown('app6b', 'SFGPUZZZ-------'), false);
  assert.equal(await symbolKnown('app6d', '10031000001211000000'), true);
});

test('the service finds symbols by what they stand for without mil-sym-ts', () => {
  const found = namedSymbols('infantry', 5);
  assert.ok(found.some(one => one.app6b === 'SFGPUCI--------' && one.app6d === '10031000001211000000'));
  assert.equal(namedSymbols('no such thing at all').length, 0);
});
