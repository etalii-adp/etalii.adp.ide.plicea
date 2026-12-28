/* Where the atoms and bonds of a formula went when somebody else changed it (client/follow.ts), of a file whose
   molecules, atoms and bonds have no ids. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { followElements } from '../client/follow';
import { readOf } from '../client/shared';
import { present } from '../../../../../core/platform/present';
import { atomKey, atomOfKey, bondKey, moleculeKey } from '../format/edit/parts';

const atom = (element: string, x: number): string => `<atom elementType="${element}" x2="${x}" y2="0"/>`;
const file = (...molecules: string[][]): string =>
  `<cml xmlns="http://www.xml-cml.org/schema">\n${molecules
    .map(atoms => `<molecule>\n<atomArray>\n${atoms.join('\n')}\n</atomArray>\n</molecule>`)
    .join('\n')}\n</cml>\n`;
/* the key of an atom of a file: which of which molecule */
const key = (text: string, molecule: number, at: number): string => {
  const one = present(readOf(text).document.molecules[molecule], `molecule ${molecule}`);
  return atomKey(one.key, present(one.atoms[at], `atom ${at}`).key);
};
const water = ['O', 'H', 'H'].map((element, at) => atom(element, at));
const salt = [atom('Na', 5), atom('Cl', 6)];
const was = file(water, salt);
const at = (now: string, element: string): string | undefined =>
  followElements({ text: was }, { text: now }).at(element);

test('an atom without an id is found again when a molecule or an atom before it is gone, or one was added', () => {
  const alone = file(salt);
  assert.equal(at(alone, key(was, 1, 1)), key(alone, 0, 1));
  assert.equal(at(alone, key(was, 0, 0)), undefined);
  const less = file(water, salt.slice(1));
  assert.equal(at(less, key(was, 1, 1)), key(less, 1, 0));
  assert.equal(at(less, key(was, 1, 0)), undefined);
  const more = file([atom('C', 9), ...water], salt);
  assert.equal(at(more, key(was, 0, 2)), key(more, 0, 3));
});

test('an atom without an id is found in the molecule it is in, whatever the others hold', () => {
  const found = [0, 1].map(molecule => atomOfKey(readOf(was).structure, key(was, molecule, 0))?.atom.element);
  assert.deepEqual(found, ['O', 'Na']);
});

test('an atom that was moved or made another element is still the one it was', () => {
  const now = file([atom('O', 0), atom('F', 1.5), atom('H', 2)], salt);
  assert.equal(at(now, key(was, 0, 1)), key(now, 0, 1));
  assert.equal(at(now, key(was, 0, 2)), key(now, 0, 2));
});

test('an atom and a bond with an id are where that is', () => {
  const named = (first: string, second: string): string =>
    `<cml xmlns="http://www.xml-cml.org/schema"><molecule id="m"><atomArray>${first}${second}</atomArray><bondArray><bond id="b" atomRefs2="a1 a2" order="1"/></bondArray></molecule></cml>`;
  const [one, two] = ['<atom id="a1" elementType="C" x2="0" y2="0"/>', '<atom id="a2" elementType="C" x2="1" y2="0"/>'];
  const moves = followElements({ text: named(one, two) }, { text: named(two, one) });
  for (const element of [atomKey('m', 'a1'), atomKey('m', 'a2'), bondKey('m', 'b'), moleculeKey('m')]) {
    assert.equal(moves.at(element), element);
  }
});
