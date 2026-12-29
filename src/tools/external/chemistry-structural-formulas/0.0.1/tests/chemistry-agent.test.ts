/* What a structural formula offers the agent: it reads the molecules in words, with their formula, atoms and bonds by
   their ids, and every function changes the file through the edits the diagram makes; a mistake in what was asked is
   refused with why. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newEmptyFile } from '../disk/starter';
import { agent } from '../service/agent/agent';
import { formulaOf } from '../format/chemistry';
import { structureOf } from '../format/model';
import { readCml } from '../format/read-cml';
import { present } from '../../../../../core/platform/present';

const run = (doc: string, name: string, args: Record<string, unknown>) => {
  const one = agent.functions.find(fn => fn.name === name);
  assert.ok(one, name);
  return one.run(doc, args);
};
const moleculesOf = (doc: string) => structureOf(readCml(doc)).molecules;

test('every function says what it does and asks for typed values, never a text of JSON', () => {
  assert.equal(agent.functions.length, 12);
  for (const one of agent.functions) {
    assert.ok(one.meta?.title && one.meta.effect, one.name);
    for (const [name, parameter] of Object.entries(one.parameters.properties)) {
      assert.notEqual((parameter as { type?: string }).type, 'object', `${one.name}.${name}`);
    }
  }
});

test('the agent draws a molecule from its SMILES, builds on it, and reads it back', () => {
  assert.match(run(newEmptyFile(), 'read_structure', {}).said, /no molecules yet/);
  const acid = present(
    run(newEmptyFile(), 'add_molecule', { smiles: 'CC(=O)O', title: 'Acetic acid' }).document,
    "run(newEmptyFile(), 'add_molecule', { smiles: 'CC(=O)O', ...",
  );
  const [molecule] = moleculesOf(acid);
  assert.equal(formulaOf(present(molecule, 'molecule')), 'C2H4O2');
  assert.equal(present(molecule, 'molecule').title, 'Acetic acid');
  const read = run(acid, 'read_structure', {}).said;
  assert.match(read, /"Acetic acid": C2H4O2, 60\.05 g\/mol/);
  const first = present(present(molecule, 'molecule').atoms[0], "present(molecule, 'molecule').atoms[0]").id;
  const chlorinated = present(
    run(acid, 'add_atom', { element: 'Cl', bonded_to: first }).document,
    "run(acid, 'add_atom', { element: 'Cl', bonded_to: first }...",
  );
  assert.equal(formulaOf(present(moleculesOf(chlorinated)[0], 'moleculesOf(chlorinated)[0]')), 'C2H3ClO2');
  const charged = present(
    run(acid, 'change_atom', {
      atom: present(present(molecule, 'molecule').atoms[3], "present(molecule, 'molecule').atoms[3]").id,
      charge: -1,
    }).document,
    "run(acid, 'change_atom', { atom: present(present(molecule...",
  );
  assert.equal(formulaOf(present(moleculesOf(charged)[0], 'moleculesOf(charged)[0]')), 'C2H3O2−');
  const triple = run(acid, 'change_bond', {
    from: present(present(molecule, 'molecule').atoms[0], "present(molecule, 'molecule').atoms[0]").id,
    to: present(present(molecule, 'molecule').atoms[1], "present(molecule, 'molecule').atoms[1]").id,
    order: 'triple',
  });
  assert.match(triple.said, /takes at most 4 bonds/);
});

test('rings, groups, removals, arranging and titles go through the same edits', () => {
  const benzene = present(
    run(newEmptyFile(), 'add_ring', { size: 6, aromatic: true }).document,
    "run(newEmptyFile(), 'add_ring', { size: 6, aromatic: true...",
  );
  const [ring] = moleculesOf(benzene);
  assert.equal(formulaOf(present(ring, 'ring')), 'C6H6');
  const phenol = present(
    run(benzene, 'add_group', {
      smiles: 'O',
      atom: present(present(ring, 'ring').atoms[0], "present(ring, 'ring').atoms[0]").id,
    }).document,
    "run(benzene, 'add_group', { smiles: 'O', atom: present(pr...",
  );
  assert.equal(formulaOf(present(moleculesOf(phenol)[0], 'moleculesOf(phenol)[0]')), 'C6H6O');
  const titled = present(
    run(phenol, 'set_title', { molecule: present(ring, 'ring').id, title: 'Phenol' }).document,
    "run(phenol, 'set_title', { molecule: present(ring, 'ring'...",
  );
  assert.equal(present(moleculesOf(titled)[0], 'moleculesOf(titled)[0]').title, 'Phenol');
  const flipped = present(
    run(titled, 'arrange_molecule', { molecule: 'Phenol', how: 'flip_horizontal' }).document,
    "run(titled, 'arrange_molecule', { molecule: 'Phenol', how: 'flip_h...",
  );
  assert.equal(formulaOf(present(moleculesOf(flipped)[0], 'moleculesOf(flipped)[0]')), 'C6H6O');
  const gone = present(
    run(titled, 'remove_elements', { molecules: ['Phenol'] }).document,
    "run(titled, 'remove_elements', { molecules: ['Phenol'] }).document",
  );
  assert.equal(moleculesOf(gone).length, 0);
});

test('what cannot be done is refused with why', () => {
  const acid = present(
    run(newEmptyFile(), 'add_molecule', { smiles: 'CC(=O)O' }).document,
    "run(newEmptyFile(), 'add_molecule', { smiles: 'CC(=O)O' }...",
  );
  assert.throws(() => run(acid, 'add_atom', { element: 'Xx' }));
  assert.throws(() => run(acid, 'add_atom', { element: 'C', bonded_to: 'nowhere' }));
  assert.throws(() => run(newEmptyFile(), 'add_molecule', { smiles: 'C1CC' }));
  assert.throws(() => run(acid, 'add_ring', { size: 40 }));
  assert.throws(() => run(acid, 'set_title', { molecule: 'Unknown', title: 'x' }));
});
