/* What is wrong in a file of CML, each where it is written and as the element of the designer it is about, so that the
   service lists it in the Problems whenever the file changes (service/checks) and a pick there selects what it is
   about. An error is where the file breaks CML: it is no well-formed XML, its root is no cml or molecule, an atom names
   no element or has the id of another, a bond names an atom its molecule does not have or joins an atom with itself.
   A warning is what a chemist would correct: an atom with more bonds than its element takes, a bond order CML does not
   know, two bonds between the same atoms, and an atom with no place, which the designer places. */
import { atomProblem } from './chemistry';
import { structureOf } from './model';
import { placeOf, type CmlDocument } from './read';
import { textOrder } from '../../../../../core/platform/texts/order';
import { present } from '../../../../../core/platform/present';
import { atomKey, bondKey, moleculeKey } from './edit/parts';

export interface CmlFinding {
  readonly message: string;
  readonly severity: 'error' | 'warning';
  readonly line: number;
  readonly column: number;
  /* the element of the designer it is about, where it is one */
  readonly element?: string;
}

/** Everything wrong in a CML document, in the order of the file. */
export function findingsOf(document: CmlDocument): CmlFinding[] {
  if (!document.text.trim()) {
    return [{ message: 'The file is empty: it holds no CML.', severity: 'error', line: 1, column: 1 }];
  }
  if (document.fault) {
    return [
      {
        message: `The file is not well-formed XML: ${document.fault.message}`,
        severity: 'error',
        line: document.fault.line,
        column: document.fault.column,
      },
    ];
  }
  const found: CmlFinding[] = [];
  const root = present(document.root, 'document.root');
  if (root.name !== 'cml' && root.name !== 'molecule') {
    found.push({
      message: `The root element is ${root.name}, and a file of CML has cml or molecule.`,
      severity: 'error',
      ...placeOf(document.text, root.tag.start),
    });
  }
  const structure = structureOf(document);
  const seenMolecules = new Set<string>();
  document.molecules.forEach((read, at) => {
    const molecule = present(structure.molecules[at], 'structure.molecules[at]');
    if (read.id && seenMolecules.has(read.id)) {
      found.push({
        message: `Two molecules have the id "${read.id}".`,
        severity: 'error',
        line: read.line,
        column: read.column,
        element: moleculeKey(read.key),
      });
    }
    if (read.id) {
      seenMolecules.add(read.id);
    }
    const ids = new Set<string>();
    read.atoms.forEach((atom, index) => {
      const element = atomKey(read.key, atom.key);
      const where = { line: atom.line, column: atom.column };
      if (atom.id && ids.has(atom.id)) {
        found.push({
          message: `Two atoms of the molecule have the id "${atom.id}".`,
          severity: 'error',
          ...where,
          element,
        });
      }
      if (atom.id) {
        ids.add(atom.id);
      } else if (read.bonds.length) {
        found.push({ message: 'The atom has no id, so no bond can name it.', severity: 'warning', ...where, element });
      }
      const problem = atomProblem(molecule, present(molecule.atoms[index], 'molecule.atoms[index]'));
      if (problem) {
        found.push({
          message: problem,
          severity: problem.includes('takes at most') ? 'warning' : 'error',
          ...where,
          element,
        });
      }
      if (atom.x === undefined) {
        found.push({
          message:
            'The atom has no place in two dimensions (x2 and y2): the designer places it, and writes the place once the molecule is changed or cleaned up.',
          severity: 'warning',
          ...where,
          element,
        });
      }
    });
    const pairs = new Set<string>();
    for (const bond of read.bonds) {
      const element = bondKey(read.key, bond.key);
      const where = { line: bond.line, column: bond.column };
      for (const end of [bond.from, bond.to]) {
        if (!end || !ids.has(end)) {
          found.push({
            message: end
              ? `The bond names the atom "${end}", which the molecule does not have.`
              : 'The bond does not name two atoms (atomRefs2).',
            severity: 'error',
            ...where,
            element,
          });
        }
      }
      if (bond.from && bond.from === bond.to) {
        found.push({ message: 'The bond joins an atom with itself.', severity: 'error', ...where, element });
      }
      if (bond.unknownOrder !== undefined) {
        found.push({
          message: `"${bond.unknownOrder}" is no bond order of CML (1, 2, 3 or A): it is drawn as a single bond.`,
          severity: 'warning',
          ...where,
          element,
        });
      }
      const pair = [bond.from, bond.to].sort(textOrder).join(' ');
      if (pairs.has(pair)) {
        found.push({ message: 'Two bonds join the same two atoms.', severity: 'warning', ...where, element });
      }
      pairs.add(pair);
    }
  });
  return found.sort((a, b) => a.line - b.line || a.column - b.column);
}
