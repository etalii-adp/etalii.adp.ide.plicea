/* The Chemical Markup Language as the Chemistry Structural Formula Designer reads and writes it (format/): atoms and
   bonds in their full and compact forms, places in two and three dimensions, what a chemist reads from a molecule
   (formula, masses, hydrogens, rings), SMILES both ways, what is wrong in a file, and a change written as splices that
   leave everything else of the file as it was. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readCml } from '../format/read-cml';
import { structureOf } from '../format/model';
import { cmlOf } from '../format/write';
import { written } from '../format/written';
import { findingsOf } from '../format/findings';
import {
  exactMassOf,
  formulaOf,
  implicitHydrogens,
  molarMassOf,
  ringCountOf,
  unsaturationOf,
} from '../format/chemistry';
import { readSmiles, smilesOf } from '../format/smiles';
import { sprout } from '../format/edit';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { present } from '../../../../../core/platform/present';
import { addSmilesMolecule } from '../format/edit/groups';

const FORMALDEHYDE = `<?xml version="1.0"?>
<!-- written by hand -->
<cml xmlns="http://www.xml-cml.org/schema" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <dc:title>Formaldehyde</dc:title>
  <molecule id="m1" title="Formaldehyde">
    <name>methanal</name>
    <atomArray>
      <atom id="a1" elementType="C" x2="0" y2="0"/>
      <atom id="a2" elementType="O" x2="1.5" y2="0"/>
    </atomArray>
    <bondArray>
      <bond id="b1" atomRefs2="a1 a2" order="2"/>
    </bondArray>
    <property dictRef="cml:mp"><scalar>-92</scalar></property>
  </molecule>
</cml>
`;

/* a molecule made from its SMILES, as the designer and the agent make one */
const made = (smiles: string) => {
  const structure: Parameters<typeof addSmilesMolecule>[0] = { molecules: [] };
  addSmilesMolecule(structure, smiles);
  return present(structure.molecules[0], 'structure.molecules[0]');
};

test('a file of CML is read as molecules of atoms and bonds, with its title and places', () => {
  const document = readCml(FORMALDEHYDE);
  assert.equal(document.fault, undefined);
  assert.equal(document.root?.name, 'cml');
  const [molecule] = structureOf(document).molecules;
  assert.equal(present(molecule, 'molecule').title, 'Formaldehyde');
  assert.deepEqual(
    present(molecule, 'molecule').atoms.map(atom => [atom.id, atom.element, atom.x, atom.y]),
    [
      ['a1', 'C', 0, 0],
      ['a2', 'O', 1.5, 0],
    ],
  );
  assert.deepEqual(present(molecule, 'molecule').bonds, [{ id: 'b1', from: 'a1', to: 'a2', order: 2 }]);
  assert.equal(formulaOf(present(molecule, 'molecule')), 'CH2O');
  assert.equal(
    implicitHydrogens(
      present(molecule, 'molecule'),
      present(present(molecule, 'molecule').atoms[0], "present(molecule, 'molecule').atoms[0]"),
    ),
    2,
  );
  assert.deepEqual(findingsOf(document), []);
});

test('the compact form, places in three dimensions and the orders S, D and T are read as well', () => {
  const compact =
    readCml(`<molecule id="m"><atomArray atomID="a1 a2 a3" elementType="C C N" x3="0 1.5 3" y3="0 0 0" z3="0 0 0"/>
<bondArray atomRef1="a1 a2" atomRef2="a2 a3" order="S T"/></molecule>`);
  const [molecule] = structureOf(compact).molecules;
  assert.equal(formulaOf(present(molecule, 'molecule')), 'C2H3N');
  assert.deepEqual(
    present(molecule, 'molecule').bonds.map(bond => bond.order),
    [1, 3],
  );
  assert.equal(
    present(
      present(compact.molecules[0], 'compact.molecules[0]').atoms[2],
      "present(compact.molecules[0], 'compact.molecules[0]').ato...",
    ).from3d,
    true,
  );
});

test('a change is written as splices: what was not changed stays as it was, comments and other elements too', () => {
  const document = readCml(FORMALDEHYDE);
  const structure = structureOf(document);
  const molecule = present(structure.molecules[0], 'structure.molecules[0]');
  sprout(structure, molecule.id, 'a1', 'O');
  const text = written(document, structure);
  assert.ok(text.includes('<!-- written by hand -->'));
  assert.ok(text.includes('<dc:title>Formaldehyde</dc:title>'));
  assert.ok(text.includes('<property dictRef="cml:mp"><scalar>-92</scalar></property>'));
  assert.ok(text.includes('<name>methanal</name>'));
  /* only an atom and a bond were added, each a line of its own */
  const added = text.split('\n').filter(line => !FORMALDEHYDE.split('\n').includes(line));
  assert.equal(added.length, 2, added.join('\n'));
  assert.match(present(added[0], 'added[0]'), /^ {6}<atom id="a\w+" elementType="O" x2="[-\d.]+" y2="[-\d.]+"\/>$/);
  assert.match(present(added[1], 'added[1]'), /^ {6}<bond id="b\w+" atomRefs2="a1 a\w+" order="1"\/>$/);
  assert.equal(
    formulaOf(present(structureOf(readCml(text)).molecules[0], 'structureOf(readCml(text)).molecules[0]')),
    'CH2O2',
  );
  /* nothing changed is written as it was */
  assert.equal(written(readCml(FORMALDEHYDE), structureOf(readCml(FORMALDEHYDE))), FORMALDEHYDE);
});

test('what a chemist reads from a molecule: formula in the order of Hill, masses, rings and unsaturation', () => {
  const caffeine = made('Cn1cnc2c1c(=O)n(C)c(=O)n2C');
  assert.equal(formulaOf(caffeine), 'C8H10N4O2');
  assert.equal(molarMassOf(caffeine).toFixed(2), '194.19');
  assert.equal(exactMassOf(caffeine).toFixed(4), '194.0804');
  assert.equal(ringCountOf(caffeine), 2);
  assert.equal(unsaturationOf(caffeine), 6);
  assert.equal(formulaOf(made('CC(=O)Oc1ccccc1C(=O)O')), 'C9H8O4');
  assert.equal(formulaOf(made('FS(F)(F)(F)(F)F')), 'F6S');
  assert.equal(formulaOf(made('C[N+](C)(C)C')), 'C4H12N+');
  assert.equal(formulaOf(made('F[P-](F)(F)(F)(F)F')), 'F6P−');
});

test('SMILES is read with aromatic rings, brackets, charges and ring closures, and written back', () => {
  const graph = readSmiles('c1ccc2ccccc2c1');
  assert.equal(graph.atoms.length, 10);
  assert.equal(formulaOf(made('c1ccc2ccccc2c1')), 'C10H8');
  assert.equal(formulaOf(made('[NH4+]')), 'H4N+');
  assert.throws(() => readSmiles('C1CC'), /ring/i);
  for (const smiles of ['CCO', 'CC(=O)O', 'C#N', 'OCCNC(=O)[O-]']) {
    const molecule = made(smiles);
    assert.equal(formulaOf(made(smilesOf(molecule))), formulaOf(molecule), smiles);
  }
});

test('what is wrong in a file is said where it is written, as an error or a warning', () => {
  const said = (text: string) =>
    findingsOf(readCml(text)).map(finding => [finding.severity, finding.message, finding.line]);
  assert.deepEqual(said(''), [['error', 'The file is empty: it holds no CML.', 1]]);
  assert.equal(present(said('<cml><molecule>')[0], "said('<cml><molecule>')[0]")[0], 'error');
  const wrong = said(`<cml>
<molecule id="m">
<atomArray>
<atom id="a1" elementType="C" x2="0" y2="0"/>
<atom id="a1" elementType="Xx" x2="1" y2="0"/>
<atom id="a3" elementType="O"/>
</atomArray>
<bondArray>
<bond atomRefs2="a1 a9" order="1"/>
<bond atomRefs2="a3 a3" order="5"/>
</bondArray>
</molecule>
</cml>`);
  assert.deepEqual(
    wrong.map(one => one[2]),
    wrong.map(one => one[2]).sort((a, b) => Number(a) - Number(b)),
  );
  const messages = wrong.map(one => one[1]).join('\n');
  assert.match(messages, /Two atoms of the molecule have the id "a1"/);
  assert.match(messages, /"Xx" is no element/);
  assert.match(messages, /no place in two dimensions/);
  assert.match(messages, /names the atom "a9", which the molecule does not have/);
  assert.match(messages, /joins an atom with itself/);
  assert.match(messages, /"5" is no bond order of CML/);
  /* five bonds on a carbon */
  const crowded = said(cmlOf({ molecules: [made('CC(C)(C)(C)C')] }));
  assert.match(String(crowded[0]?.[1]), /C takes at most 4 bonds, and this one has 5/);
  assert.equal(crowded[0]?.[0], 'warning');
});

test('a new structural formula and every example of the Atlas Platform are read with nothing wrong', () => {
  assert.deepEqual(findingsOf(readCml(newEmptyFile())), []);
  const example = structureOf(readCml(newExampleFile()));
  assert.deepEqual(findingsOf(readCml(newExampleFile())), []);
  assert.equal(example.molecules[0]?.title, 'Ethanol');
  const folder = join(process.cwd(), 'examples/atlas-platform/chemistry');
  const files = readdirSync(folder).filter(name => name.endsWith('.cml'));
  assert.equal(files.length, 5);
  for (const name of files) {
    const document = readCml(readFileSync(join(folder, name), 'utf8'));
    assert.deepEqual(findingsOf(document), [], name);
    assert.ok(
      structureOf(document).molecules.every(molecule => molecule.title),
      name,
    );
  }
});
