/* The molecules and atoms of a structural formula as Link and search list them, and what is wrong in a file as the
   service says it whenever the file changes. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newEmptyFile } from '../disk/starter';
import { items } from '../service/items/items';
import { checks } from '../service/checks/checks';
import { cmlOf } from '../format/write';
import { structureOf } from '../format/model';
import { readCml } from '../format/read';
import { addSmilesMolecule } from '../format/edit';

const ethanol = (): string => {
  const structure = structureOf(readCml(newEmptyFile()));
  addSmilesMolecule(structure, 'CCO', 'Ethanol');
  return cmlOf(structure);
};

test('molecules and their atoms are listed, and a new id is written in its place and in the bonds naming it', () => {
  const text = ethanol();
  const listed = items.items(text);
  const molecule = listed.find(one => one.what === 'Molecule')!;
  assert.equal(molecule.name, 'Ethanol');
  const atoms = listed.filter(one => one.what === 'Atom');
  assert.equal(atoms.length, 3);
  assert.deepEqual(atoms[0]!.path, ['Ethanol']);
  const renamed = items.update(text, { key: atoms[0]!.key, newId: 'methyl' })!;
  assert.ok(renamed.includes('id="methyl"'));
  assert.ok(new RegExp(`atomRefs2="methyl ${atoms[1]!.key}"`).test(renamed), renamed);
  const titled = items.update(text, { key: molecule.key, name: 'Alcohol' })!;
  assert.equal(structureOf(readCml(titled)).molecules[0]!.title, 'Alcohol');
  assert.equal(items.update(text, { key: 'nothing', name: 'x' }), undefined);
  assert.equal(items.accepts('a b'), false);
  assert.equal(items.accepts('carbon-1'), true);
});

test('the service says what is wrong on the line it is written in', async () => {
  assert.deepEqual(await checks({ text: newEmptyFile(), beside: async () => undefined }), []);
  const found = await checks({
    text: '<cml>\n<molecule id="m1">\n<atomArray>\n<atom id="a1" elementType="Qq" x2="0" y2="0"/>\n</atomArray>\n</molecule>\n</cml>\n',
    beside: async () => undefined,
  });
  assert.equal(found.length, 1);
  assert.deepEqual(
    found.map(one => (typeof one === 'string' ? one : [one.severity, one.line])),
    [['error', 4]],
  );
  const broken = await checks({ text: '<cml><molecule>', beside: async () => undefined });
  assert.ok(broken.some(one => typeof one !== 'string' && one.severity === 'error'));
});
