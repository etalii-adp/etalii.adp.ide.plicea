/* What a way of the Toolbox does where it is used on the plane: on an atom, on a bond, on an empty place, and from an
   atom dragged to another atom or to an empty place, as the structure editors chemists use do it (format/edit.ts says
   each operation). Each answers what the designer selects afterwards, or null where the way does nothing there. */
import { addAtom, bondAtoms, nextOrder, removeParts, setCharge, setElement, setStereo, sprout } from '../format/edit';
import { bondBetween, bondsOf, type Structure } from '../format/model';
import type { Point } from '../format/layout';
import type { WayOf } from './toolbox';
import { present } from '../../../../../core/platform/present';
import { atomOfKey, bondOfKey, partsOf } from '../format/edit/parts';
import { addGroup, addRing, addSmilesMolecule } from '../format/edit/groups';

/* where a way is used: on an atom or a bond by its key, or at a place of CML */
export type Target = { atom: string } | { bond: string } | { at: Point };

/** Uses a way where it was clicked, or where an entry of the Toolbox was added; answers what is selected afterwards. */
export function usedOn(structure: Structure, way: WayOf, target: Target): string | null {
  if (way.what === 'select') {
    return null;
  }
  if (way.what === 'erase') {
    if ('at' in target) {
      return null;
    }
    removeParts(structure, ['atom' in target ? target.atom : target.bond]);
    return '';
  }
  if ('atom' in target) {
    const found = atomOfKey(structure, target.atom);
    if (!found) {
      return null;
    }
    const { molecule, atom } = found;
    switch (way.what) {
      case 'atom':
        if (atom.element !== way.element) {
          setElement(atom, way.element);
          return target.atom;
        }
        return sprout(structure, molecule.id, atom.id, way.element);
      case 'bond': {
        const made = sprout(structure, molecule.id, atom.id, 'C', way.order);
        if (way.stereo) {
          const bond = present(
            bondBetween(molecule, atom.id, present(partsOf(made), 'partsOf(made)').id),
            "bondBetween(molecule, atom.id, present(partsOf(made), 'pa...",
          );
          setStereo(bond, way.stereo, atom.id);
        }
        return made;
      }
      case 'ring':
        /* an atom at the end of a chain becomes an atom of the ring; one inside a chain gets the ring on a bond */
        return addRing(structure, way.size, way.aromatic, {
          atom: target.atom,
          spiro: bondsOf(molecule, atom.id).length < 2,
        }).join(' ');
      case 'group':
        return addGroup(structure, way.smiles, { atom: target.atom }).join(' ');
      case 'molecule':
        return addSmilesMolecule(structure, way.smiles, way.label);
      case 'charge':
        setCharge(atom, (atom.charge ?? 0) + way.by);
        return target.atom;
    }
  }
  if ('bond' in target) {
    const found = bondOfKey(structure, target.bond);
    if (!found) {
      return null;
    }
    const { bond } = found;
    switch (way.what) {
      case 'bond':
        if (way.stereo) {
          setStereo(bond, way.stereo, bond.stereo === way.stereo ? bond.to : bond.from);
        } else {
          bond.order = bond.order === way.order && !bond.stereo ? nextOrder(bond.order) : way.order;
          delete bond.stereo;
        }
        return target.bond;
      case 'ring':
        return addRing(structure, way.size, way.aromatic, { bond: target.bond }).join(' ');
      case 'molecule':
        return addSmilesMolecule(structure, way.smiles, way.label);
      default:
        return null;
    }
  }
  switch (way.what) {
    case 'atom':
      return addAtom(structure, way.element, target.at);
    case 'bond': {
      const first = addAtom(structure, 'C', target.at);
      return usedOn(structure, way, { atom: first });
    }
    case 'ring':
      return addRing(structure, way.size, way.aromatic, { at: target.at }).join(' ');
    case 'group':
      return addGroup(structure, way.smiles, { at: target.at }).join(' ');
    case 'molecule':
      return addSmilesMolecule(structure, way.smiles, way.label, target.at);
    default:
      return null;
  }
}

/** A bond drawn by a drag from an atom: to another atom, a bond between the two (of two molecules, one molecule); to an
    empty place, a new atom there, bonded. The element of the way where it is an element, else carbon; the order and
    the wedge or hash of the way where it is a bond, else single. Answers the bond, or the new atom. */
export function drawnFrom(
  structure: Structure,
  way: WayOf,
  from: string,
  to: { atom: string } | { at: Point },
): string {
  const order = way.what === 'bond' ? way.order : 1;
  const stereo = way.what === 'bond' ? way.stereo : undefined;
  if ('atom' in to) {
    return bondAtoms(structure, from, to.atom, order, stereo);
  }
  const element = way.what === 'atom' ? way.element : 'C';
  const parts = present(partsOf(from), 'partsOf(from)');
  const made = addAtom(structure, element, to.at, parts.molecule);
  const bond = bondAtoms(structure, from, made, order, stereo);
  return way.what === 'atom' ? made : bond;
}

/** What a key does to the atom or bond the pointer is over, as in ChemDraw and JME: an element by its letter, 1, 2 or
    3 a bond of that order from an atom or on a bond, + and - the charge of an atom. Answers what is selected
    afterwards, or null where the key does nothing there. */
export function keyedOn(
  structure: Structure,
  key: string,
  target: { atom: string } | { bond: string },
  element?: string,
): string | null {
  const order = key === '1' ? 1 : key === '2' ? 2 : key === '3' ? 3 : undefined;
  if ('bond' in target) {
    const found = bondOfKey(structure, target.bond);
    if (!found || !order) {
      return null;
    }
    found.bond.order = order;
    delete found.bond.stereo;
    return target.bond;
  }
  const found = atomOfKey(structure, target.atom);
  if (!found) {
    return null;
  }
  const { molecule, atom } = found;
  if (order) {
    return sprout(structure, molecule.id, atom.id, 'C', order);
  }
  if (key === '+' || key === '=' || key === '-') {
    setCharge(atom, (atom.charge ?? 0) + (key === '-' ? -1 : 1));
    return target.atom;
  }
  if (element) {
    setElement(atom, element);
    return target.atom;
  }
  return null;
}
