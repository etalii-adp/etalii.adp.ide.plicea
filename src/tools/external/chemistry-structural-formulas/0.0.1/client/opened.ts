/* Designer: a structural formula in the Chemical Markup Language (Peter, 2026-12-18). Its molecules show as skeletal
   formulas on a plane (opened.tsx, drawn from geometry.ts), worked on as in the structure editors chemists use
   (XDrawChem, JChemPaint, Molsketch, JME, ChemDraw, MarvinSketch, ChemDoodle, ChemSketch, BIOVIA Draw):

   - the Toolbox's entries are ways to work (toolbox.ts): an element, a bond, a ring, a group, a molecule or a charge is
     used with a click on an atom, on a bond or on the empty plane, and an element or a bond is drawn by a drag from an
     atom, to another atom or to an empty place, in steps of 30 degrees (operations.ts); double-clicking an entry adds it
     to what is selected, else beside what there is;
   - with Select, a click selects, Shift or Ctrl adds, a frame selects what it touches, a double click selects a whole
     molecule, and a drag moves what is selected; with Erase a click takes an atom or a bond away;
   - over an atom or a bond the keys work on it at once, as in ChemDraw: a letter sets an element, 1, 2 or 3 a bond, +
     and - a charge;
   - the Properties change what is selected (properties.ts), a right click opens its menu (Clean Up, flips, the hydrogens,
     Copy as SMILES, Link, Collaborate), and what is wrong is listed in the Problems and ringed in red.

   Every change is made in the text of the file by splices (format/write.ts), as one step of Undo, so the file is read
   by any other program of CML as it was, and two people who share it change it together as text (spec 102). */
import {
  type Collaborator,
  type Doing,
  type HeldSelect,
  type KeyScope,
  type MenuEntry,
  type Presence,
  type Shown,
  type Tool,
  type ToolboxGroup,
  idsOf,
  toolBy,
} from '../../../../../core/client/portal/tool/kit';
import type { CmlBox } from '../document';
import { type RefObject, type VNode, h } from 'preact';
import { newEmptyFile } from '../disk/starter';
import { WAYS, wayOf } from './toolbox';
import { edited, readOf, saidOf } from './shared';
import { type Target, usedOn } from './operations';
import { atomsOfKeys, removeParts } from '../format/edit';
import { followElements } from './follow';
import { severalOf } from './structure/several-of';
import { sheetOf } from './structure/sheet-of';
import type { Atom, Molecule, Structure } from '../format/model';
import type { Point } from '../format/layout';
import { type Drawing, type DrawnMolecule, drawingOf, fromPlane } from './structure/geometry';
import { present } from '../../../../../core/platform/present';
import { atomKey, partsOf } from '../format/edit/parts';

/* what a structural formula asks of a collaboration, for the document it shows (spec 102) */
export interface Together {
  offer: () => MenuEntry | null;
  presence: () => Presence | null;
  watch: (changed: () => void) => () => void;
  report: (what: Doing) => void;
  follow: (id: string | null) => void;
}

/* the props the template is drawn with */
export type FormulaShown = Shown<CmlBox> & { together?: Together; groups: readonly ToolboxGroup[] };

/* the tool, drawn with the components of its template (opened.tsx), which hands them in with the Toolbox's groups, whose
   entries it draws */
export const viewWith = ({
  StructuralFormula,
  toolboxGroups,
}: {
  StructuralFormula: (props: FormulaShown) => VNode;
  toolboxGroups: () => readonly ToolboxGroup[];
}): Tool =>
  toolBy(host => {
    const groups = toolboxGroups();
    return host.shell.editor<CmlBox>({
      text: true,
      View: given =>
        h(StructuralFormula, {
          ...given,
          groups,
          together: {
            offer: () => host.collaboration.offer(given.item),
            presence: () => host.collaboration.presence(given.item),
            watch: changed => host.collaboration.watch(given.item, changed),
            report: what => {
              host.collaboration.report(given.item, what);
            },
            follow: id => {
              host.collaboration.follow(given.item, id);
            },
          },
        }) as VNode,
      empty: () => ({ text: newEmptyFile() }),
      onto: 'the structural formula',
      ways: WAYS,
      offers: groups,
      search: 'Search atoms, rings, groups and molecules',
      /* An entry that is double-clicked or dropped: dropped on the plane it goes there, else onto the atom or bond that
         is selected alone, else beside what there is. */
      add: (box, { entry, at, picked, item }) => {
        const way = wayOf(entry);
        if (!way) {
          return picked;
        }
        try {
          const done = edited(box.text, structure => {
            const target = targetOf(structure, picked, at);
            return usedOn(structure, way, target) ?? usedOn(structure, way, besideAll(structure));
          });
          box.text = done.text;
          return done.made ?? picked;
        } catch (error) {
          host.problems.failed(item, saidOf(error));
          return picked;
        }
      },
      follow: followElements,
      asks: true,
      selection: {
        all: doc =>
          readOf(doc.text).structure.molecules.flatMap(molecule =>
            molecule.atoms.map(atom => atomKey(molecule.id, atom.id)),
          ),
        remove: (box, elements) => {
          box.text = edited(box.text, structure => {
            removeParts(structure, elements);
          }).text;
        },
        several: severalOf,
      },
      sheet: sheetOf,
    });
  });

/* where an entry of the Toolbox is added: where it was dropped, else on what is selected alone, else beside all */
function targetOf(structure: Structure, picked: string, at: Point | undefined): Target {
  if (at) {
    return { at: fromPlane(drawingOf(structure), at) };
  }
  const ids = idsOf(picked);
  const one = ids.length === 1 ? partsOf(present(ids[0], 'ids[0]')) : undefined;
  if (one?.what === 'atom') {
    return { atom: present(ids[0], 'ids[0]') };
  }
  if (one?.what === 'bond') {
    return { bond: present(ids[0], 'ids[0]') };
  }
  return besideAll(structure);
}
/* a place to the right of every atom, at the height of the first */
function besideAll(structure: Structure): { at: Point } {
  const atoms = structure.molecules.flatMap(one => one.atoms);
  if (!atoms.length) {
    return { at: { x: 0, y: 0 } };
  }
  return { at: { x: Math.max(...atoms.map(atom => atom.x)) + 4, y: present(atoms[0], 'atoms[0]').y } };
}

/* a structure with some atoms moved by a distance of CML, drawn while they are dragged */
export function movedBy(structure: Structure, keys: readonly string[], dx: number, dy: number): Structure {
  const moving = new Set(atomsOfKeys(structure, keys).map(one => one.atom));
  return {
    molecules: structure.molecules.map(molecule => ({
      ...molecule,
      atoms: molecule.atoms.map(atom => (moving.has(atom) ? { ...atom, x: atom.x + dx, y: atom.y + dy } : atom)),
    })),
  };
}

/* the click that follows letting go after a drag is not one on what is under the pointer */
export function swallowClick(): void {
  const swallow = (event: Event): void => {
    event.stopPropagation();
    event.preventDefault();
  };
  addEventListener('click', swallow, { capture: true, once: true });
  setTimeout(() => {
    removeEventListener('click', swallow, true);
  }, 0);
}

/* what is being dragged: atoms moved by so far on the plane, or a bond drawn from an atom to a point */
export interface Moving {
  keys: readonly string[];
  dx: number;
  dy: number;
}
export interface Band {
  from: Point;
  to: Point;
}

/* what StructuralFormula is drawn with (useStructuralFormula) */
export type DrawnStructuralFormula =
  | {
      stop: 0;
    }
  | {
      stop: 1;
      drawn: Drawing;
      empty: boolean;
      selecting: {
        ids: readonly string[];
        on: (element: string) => boolean;
        press: (element: string) => (event: PointerEvent) => void;
        band: (elements: readonly string[], adds: boolean) => void;
        key: (event: KeyboardEvent) => boolean;
      };
      band: Band | null;
      moving: boolean;
      relating: boolean;
      erasing: boolean;
      framed: DrawnMolecule[];
      shared: Presence | null;
      others: readonly Collaborator[];
      held: HeldSelect;
      plane: RefObject<HTMLDivElement | null>;
      press: (key: string) => (event: PointerEvent) => void;
      whole: (key: string) => void;
      clicked: (event: PointerEvent) => void;
      over: (key: string | null) => void;
      keys: KeyScope;
      menu: (event: MouseEvent) => void;
      pointed: (event: PointerEvent) => void;
      away: () => void;
      looked: () => void;
      unfollow: (event: PointerEvent) => void;
      boxOf: (key: string) => { x: number; y: number; width: number; height: number } | undefined;
      follow: (id: string | null) => void;
      summary: string | undefined;
      atomOf: (key: string) => { molecule: Molecule; atom: Atom } | undefined;
      moleculeOf: (key: string) => Molecule | undefined;
    };
