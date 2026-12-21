/* What a person does to a structural formula with the Toolbox, the keys and the menus (format/edit.ts,
   client/operations.ts): a bond sprouted from an atom where there is room, a bond's order cycled by clicks, a ring
   fused on a bond, a group hung on an atom, two molecules joined by a bond, an element and a charge set by keys over an
   atom, wedges turned round by a flip, a molecule cleaned up, and atoms taken away with their bonds. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addGroup,
  addRing,
  addSmilesMolecule,
  atomKey,
  bondAtoms,
  bondKey,
  cleanUp,
  flipParts,
  moleculeKey,
  partsOf,
  removeParts,
  sprout,
} from '../format/edit';
import { formulaOf } from '../format/chemistry';
import { bondLengthOf, type Structure } from '../format/model';
import { drawnFrom, keyedOn, usedOn } from '../client/operations';
import { wayOf } from '../client/toolbox';
import { drawingOf, snapped, BOND_PX } from '../client/geometry';

const of = (smiles: string): Structure => {
  const structure: Structure = { molecules: [] };
  addSmilesMolecule(structure, smiles, 'Start');
  return structure;
};
const first = (structure: Structure) => structure.molecules[0]!;

test('a bond sprouts from an atom one bond long, and a chain zigzags', () => {
  const structure = of('CC');
  const molecule = first(structure);
  const made = sprout(structure, molecule.id, molecule.atoms[1]!.id);
  const atom = molecule.atoms.find(one => one.id === partsOf(made)!.id)!;
  const from = molecule.atoms[1]!;
  assert.ok(Math.abs(Math.hypot(atom.x - from.x, atom.y - from.y) - bondLengthOf(structure)) < 1e-9);
  /* 120 degrees at the middle atom */
  const back = molecule.atoms[0]!;
  const angle = Math.atan2(back.y - from.y, back.x - from.x) - Math.atan2(atom.y - from.y, atom.x - from.x);
  assert.ok(Math.abs(Math.abs((((angle * 180) / Math.PI + 540) % 360) - 180) - 120) < 1e-6);
  assert.equal(formulaOf(molecule), 'C3H8');
});

test('a click with a bond on a bond cycles its order, and a wedge clicked again turns round', () => {
  const structure = of('CC');
  const key = bondKey(first(structure).id, first(structure).bonds[0]!.id);
  const double = wayOf('bond:2')!;
  usedOn(structure, double, { bond: key });
  assert.equal(first(structure).bonds[0]!.order, 2);
  usedOn(structure, double, { bond: key });
  assert.equal(first(structure).bonds[0]!.order, 3);
  const wedge = wayOf('bond:W')!;
  usedOn(structure, wedge, { bond: key });
  const bond = first(structure).bonds[0]!;
  assert.equal(bond.order, 1);
  assert.equal(bond.stereo, 'W');
  const from = bond.from;
  usedOn(structure, wedge, { bond: key });
  assert.notEqual(first(structure).bonds[0]!.from, from);
});

test('a ring fused on a bond of benzene makes naphthalene; on an atom at the end of a chain it shares the atom', () => {
  const structure = of('c1ccccc1');
  const benzene = first(structure);
  addRing(structure, 6, true, { bond: bondKey(benzene.id, benzene.bonds[0]!.id) });
  assert.equal(formulaOf(benzene), 'C10H8');
  const chain = of('CC');
  addRing(chain, 6, false, { atom: atomKey(first(chain).id, first(chain).atoms[1]!.id), spiro: true });
  assert.equal(formulaOf(first(chain)), 'C7H14');
  assert.throws(() => addRing(chain, 5, true, { at: { x: 0, y: 0 } }), /even number/);
});

test('a group from its SMILES hangs on an atom; a bond between two molecules makes them one', () => {
  const structure = of('c1ccccc1');
  addGroup(structure, 'C(=O)O', { atom: atomKey(first(structure).id, first(structure).atoms[0]!.id) });
  assert.equal(formulaOf(first(structure)), 'C7H6O2');
  addSmilesMolecule(structure, 'CO', 'Methanol');
  assert.equal(structure.molecules.length, 2);
  const [acid, methanol] = structure.molecules;
  const oxygen = methanol!.atoms.find(atom => atom.element === 'O')!;
  bondAtoms(structure, atomKey(acid!.id, acid!.atoms[1]!.id), atomKey(methanol!.id, oxygen.id));
  assert.equal(structure.molecules.length, 1);
  assert.equal(formulaOf(first(structure)), 'C8H8O3');
});

test('keys over an atom set its element, add a bond of an order and charge it; over a bond they set its order', () => {
  const structure = of('CC');
  const molecule = first(structure);
  const atom = atomKey(molecule.id, molecule.atoms[1]!.id);
  keyedOn(structure, 'o', { atom }, 'O');
  assert.equal(formulaOf(molecule), 'CH4O');
  keyedOn(structure, '-', { atom });
  assert.equal(formulaOf(molecule), 'CH3O−');
  keyedOn(structure, '2', { atom: atomKey(molecule.id, molecule.atoms[0]!.id) });
  assert.equal(molecule.atoms.length, 3);
  keyedOn(structure, '3', { bond: bondKey(molecule.id, molecule.bonds[0]!.id) });
  assert.equal(molecule.bonds[0]!.order, 3);
});

test('a drag from an atom bonds it to another atom, or to a new atom of the element chosen', () => {
  const structure = of('C.O');
  const molecule = first(structure);
  const [carbon, oxygen] = molecule.atoms;
  const key = drawnFrom(structure, wayOf('bond:2')!, atomKey(molecule.id, carbon!.id), {
    atom: atomKey(molecule.id, oxygen!.id),
  });
  assert.equal(partsOf(key)!.what, 'bond');
  assert.equal(formulaOf(molecule), 'CH2O');
  drawnFrom(structure, wayOf('atom:N')!, atomKey(molecule.id, carbon!.id), { at: { x: 5, y: 5 } });
  assert.equal(formulaOf(molecule), 'CH3NO');
  /* the bond drawn by hand is one bond long, in steps of 30 degrees */
  const end = snapped({ x: 0, y: 0 }, { x: 100, y: 3 });
  assert.deepEqual([Math.round(end.x), Math.round(end.y)], [BOND_PX, 0]);
});

test('a flip turns a wedge into a hash, Clean Up lays a molecule out anew, and atoms go with their bonds', () => {
  const structure = of('CC(O)N');
  const molecule = first(structure);
  molecule.bonds[1]!.stereo = 'W';
  flipParts(structure, [moleculeKey(molecule.id)], true);
  assert.equal(molecule.bonds[1]!.stereo, 'H');
  for (const atom of molecule.atoms) {
    atom.x *= 3;
  }
  cleanUp(structure, molecule.id);
  const lengths = molecule.bonds.map(bond => {
    const a = molecule.atoms.find(atom => atom.id === bond.from)!;
    const b = molecule.atoms.find(atom => atom.id === bond.to)!;
    return Math.hypot(a.x - b.x, a.y - b.y);
  });
  assert.ok(Math.max(...lengths) - Math.min(...lengths) < 0.01, String(lengths));
  removeParts(structure, [atomKey(molecule.id, molecule.atoms[1]!.id)]);
  assert.equal(molecule.bonds.length, 0);
  assert.equal(molecule.atoms.length, 3);
});

test('a drawing puts every bond the same length on the plane and labels every atom but carbon', () => {
  const structure = of('OCC=O');
  const drawn = drawingOf(structure);
  assert.equal(drawn.atoms.length, 4);
  assert.deepEqual(
    drawn.atoms.map(atom => atom.parts.map(part => part.text).join('')),
    ['HO', '', '', 'O'],
  );
  /* a double bond at the end of a chain is drawn as two lines beside where the bond is */
  const double = drawn.bonds.find(bond => bond.bond.order === 2)!;
  assert.equal(double.lines.length, 2);
  assert.match(drawn.molecules[0]!.formula, /^C2H4O2 · 60\.05 g\/mol$/);
});

test('a ring or an atom put down on the empty plane is a molecule of its own', () => {
  const structure = of('CCO');
  addRing(structure, 6, true, { at: { x: 10, y: 0 } });
  assert.equal(structure.molecules.length, 2);
  assert.equal(formulaOf(structure.molecules[0]!), 'C2H6O');
  assert.equal(formulaOf(structure.molecules[1]!), 'C6H6');
});
