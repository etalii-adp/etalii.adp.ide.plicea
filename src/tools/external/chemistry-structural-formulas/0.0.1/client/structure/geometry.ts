/* What a structural formula looks like on the designer's plane, worked out from its structure (format/model.ts) for
   the template (opened.tsx) to draw: a skeletal formula as chemists draw one, as JChemPaint, ChemDraw, MarvinSketch and
   Molsketch do. A carbon is a corner where bonds meet and has no label; every other atom says its element, with the
   hydrogens it carries beside it (OH, NH2, written HO and H2N where its bonds leave to the right), its isotope before it
   and its charge after it. A double bond in a ring has its second line inside the ring, a double bond at the end of a
   chain both lines centred, a triple bond three lines, an aromatic bond a dashed second line, a wedge a filled triangle
   and a hash a row of strokes that widen away from the atom it starts at. Under each molecule stand its title and its
   molecular formula with its molar mass.

   The plane is in pixels, y downwards; a structure is in CML's units, y upwards. A bond is drawn BOND_PX long, whatever
   length its file gives its bonds, and the plane reaches beyond the atoms by whole steps, so that it does not move
   under the pointer while atoms are added near its edge. */
import {
  chargeText,
  formulaOf,
  implicitHydrogens,
  molarMassOf,
  neighboursOf,
  smallestRingOf,
} from '../../format/chemistry';
import { colourOf, labelled } from '../../format/elements';
import { centroidOf } from '../../format/place-missing';
import type { Point } from '../../format/layout';
import { bondLengthOf, bondsOf, type Atom, type Bond, type Molecule, type Structure } from '../../format/model';
import { present } from '../../../../../../core/platform/present';
import { atomKey, bondKey, moleculeKey } from '../../format/edit/parts';

/* how long a bond is drawn, in pixels of the plane */
export const BOND_PX = 40;
/* how far a bond stops short of an atom that has a label */
const GAP = 9;
/* how far the second line of a double bond is from the first, and how much shorter it is at each end */
const OFFSET = 6;
const SHORTER = 0.15;
/* how wide a character of a label is, near enough, in the main size and in the small one */
const MAIN = 8.6;
const SMALL = 6.2;
/* the least size of the plane, and the steps it grows by, in bond lengths */
const LEAST = { width: 880, height: 640 };
const STEP_BONDS = 6;

/* a line of the plane */
export interface Line {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  dashed?: boolean;
}
/* a part of a label: the symbol and the hydrogens' H in the main size, their count below, an isotope and a charge
   above */
export interface LabelPart {
  text: string;
  size: 'main' | 'sub' | 'sup';
  /* how far it goes down from the part before it, as a tspan's dy */
  dy?: number;
}
/* how far a small part is below or above the line */
const LOWER = { main: 0, sub: 4, sup: -6 } as const;
export interface DrawnAtom {
  key: string;
  molecule: string;
  atom: Atom;
  x: number;
  y: number;
  /* the label where it has one, starting at x0 on the line of y */
  parts: LabelPart[];
  x0: number;
  colour: string;
  /* what is wrong with it, said by findings */
  problem?: string;
}
export interface DrawnBond {
  key: string;
  molecule: string;
  bond: Bond;
  lines: Line[];
  /* a wedge, as the points of its triangle */
  wedge?: string;
  /* the line the pointer selects it by, from atom to atom */
  hit: Line;
}
export interface DrawnMolecule {
  key: string;
  molecule: Molecule;
  /* under its atoms: its title where it has one, and its formula with its molar mass */
  x: number;
  y: number;
  title?: string;
  formula: string;
  /* the box of its atoms on the plane */
  box: { x: number; y: number; width: number; height: number };
}
export interface Drawing {
  width: number;
  height: number;
  /* how many pixels a unit of CML is, and the place of CML at the plane's top left */
  scale: number;
  left: number;
  top: number;
  atoms: DrawnAtom[];
  bonds: DrawnBond[];
  molecules: DrawnMolecule[];
  /* where an atom is drawn, by its key */
  atomAt: Map<string, DrawnAtom>;
}

/** Where a place of CML is on the plane. */
export const toPlane = (drawing: Pick<Drawing, 'scale' | 'left' | 'top'>, at: Point): Point => ({
  x: (at.x - drawing.left) * drawing.scale,
  y: (drawing.top - at.y) * drawing.scale,
});
/** Where a point of the plane is in CML's units. */
export const fromPlane = (drawing: Pick<Drawing, 'scale' | 'left' | 'top'>, at: Point): Point => ({
  x: at.x / drawing.scale + drawing.left,
  y: drawing.top - at.y / drawing.scale,
});

/* the width of a label's parts */
const widthOf = (parts: readonly LabelPart[]): number =>
  parts.reduce((sum, part) => sum + part.text.length * (part.size === 'main' ? MAIN : SMALL), 0);

/** Whether an atom is drawn with its label: any but carbon, and a carbon alone, charged, an isotope or a radical. */
export function hasLabel(molecule: Molecule, atom: Atom): boolean {
  return (
    labelled(atom.element) || !bondsOf(molecule, atom.id).length || !!atom.charge || !!atom.isotope || !!atom.radical
  );
}

/** The label of an atom, and where it starts so that its symbol is over the atom: the hydrogens it carries on the side
    its bonds do not leave to. */
export function labelOf(
  molecule: Molecule,
  atom: Atom,
  at: Point,
  around: readonly Point[],
): { parts: LabelPart[]; x0: number } {
  const symbol: LabelPart[] = [
    ...(atom.isotope ? [{ text: String(atom.isotope), size: 'sup' as const }] : []),
    { text: atom.element || '?', size: 'main' },
  ];
  const count = atom.element === 'H' ? 0 : implicitHydrogens(molecule, atom);
  const hydrogens: LabelPart[] = count
    ? [{ text: 'H', size: 'main' }, ...(count > 1 ? [{ text: String(count), size: 'sub' as const }] : [])]
    : [];
  const charge = chargeText(atom.charge) + (atom.radical ? '•' : '');
  const after: LabelPart[] = charge ? [{ text: charge, size: 'sup' }] : [];
  /* the hydrogens go to the left where the bonds leave to the right */
  const right = around.reduce((sum, point) => sum + (point.x - at.x), 0);
  const left = hydrogens.length > 0 && around.length > 0 && right > 1;
  const ordered = left ? [...hydrogens, ...symbol, ...after] : [...symbol, ...hydrogens, ...after];
  let lowered = 0;
  const parts = ordered.map(part => {
    const dy = LOWER[part.size] - lowered;
    lowered = LOWER[part.size];
    return dy ? { ...part, dy } : part;
  });
  const before = left ? widthOf(hydrogens) : 0;
  const isotope = atom.isotope ? String(atom.isotope).length * SMALL : 0;
  return { parts, x0: at.x - before - isotope - MAIN / 2 };
}

/* a line between two points, stopped short at either end by so much */
function shortened(a: Point, b: Point, fromA: number, fromB: number): Line {
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const [ux, uy] = [(b.x - a.x) / length, (b.y - a.y) / length];
  return { x1: a.x + ux * fromA, y1: a.y + uy * fromA, x2: b.x - ux * fromB, y2: b.y - uy * fromB };
}
/* a line moved sideways by a distance, positive to the left of its direction on the plane, and shortened by a share
   of its length at each end */
function beside(line: Line, by: number, share = 0): Line {
  const length = Math.hypot(line.x2 - line.x1, line.y2 - line.y1) || 1;
  const [ux, uy] = [(line.x2 - line.x1) / length, (line.y2 - line.y1) / length];
  const [nx, ny] = [uy * by, -ux * by];
  const cut = length * share;
  return {
    x1: line.x1 + nx + ux * cut,
    y1: line.y1 + ny + uy * cut,
    x2: line.x2 + nx - ux * cut,
    y2: line.y2 + ny - uy * cut,
  };
}
/* which side of a line a point is on: positive to its left, as beside moves to */
const sideOf = (line: Line, point: Point): number =>
  (line.x2 - line.x1) * (line.y1 - point.y) - (line.y2 - line.y1) * (line.x1 - point.x);

/** The lines of a bond on the plane, between two atoms drawn at a and b. */
export function bondLines(
  bond: Bond,
  a: Point,
  b: Point,
  labels: { a: boolean; b: boolean },
  ring: Point | undefined,
  others: readonly Point[],
): Pick<DrawnBond, 'lines' | 'wedge'> {
  const main = shortened(a, b, labels.a ? GAP : 0, labels.b ? GAP : 0);
  if (bond.order === 1 && (bond.stereo === 'W' || bond.stereo === 'H')) {
    const length = Math.hypot(main.x2 - main.x1, main.y2 - main.y1) || 1;
    const [nx, ny] = [(main.y2 - main.y1) / length, -(main.x2 - main.x1) / length];
    const wide = 4;
    if (bond.stereo === 'W') {
      return {
        lines: [],
        wedge: `${main.x1},${main.y1} ${main.x2 + nx * wide},${main.y2 + ny * wide} ${main.x2 - nx * wide},${main.y2 - ny * wide}`,
      };
    }
    const strokes = Math.max(4, Math.round(length / 5));
    return {
      lines: Array.from({ length: strokes }, (_, i) => {
        const share = (i + 1) / strokes;
        const [x, y] = [main.x1 + (main.x2 - main.x1) * share, main.y1 + (main.y2 - main.y1) * share];
        const half = wide * share;
        return { x1: x + nx * half, y1: y + ny * half, x2: x - nx * half, y2: y - ny * half };
      }),
    };
  }
  if (bond.order === 3) {
    return { lines: [main, beside(main, 5), beside(main, -5)] };
  }
  if (bond.order === 2 || bond.order === 'A') {
    const dashed = bond.order === 'A';
    /* inside its ring, else to the side its other neighbours are on, else both lines centred */
    let side = 0;
    if (ring) {
      side = Math.sign(sideOf(main, ring));
    } else {
      const left = others.filter(point => sideOf(main, point) > 0).length;
      const right = others.filter(point => sideOf(main, point) < 0).length;
      if (left && !right) {
        side = 1;
      } else if (right && !left) {
        side = -1;
      } else if (left !== right && Math.min(left, right) > 0) {
        side = left > right ? 1 : -1;
      }
    }
    if (!side && !dashed) {
      return { lines: [beside(main, OFFSET / 2), beside(main, -OFFSET / 2)] };
    }
    const second = beside(main, (side || 1) * OFFSET, ring || side ? SHORTER : 0);
    return { lines: [main, { ...second, ...(dashed ? { dashed: true } : {}) }] };
  }
  return { lines: [main] };
}

/** The drawing of a structure: its atoms, bonds and molecules on the plane, what is wrong with its atoms by findings
    (an atom's key to what is said of it). */
export function drawingOf(structure: Structure, problems: ReadonlyMap<string, string> = new Map()): Drawing {
  const atoms = structure.molecules.flatMap(molecule => molecule.atoms);
  const length = bondLengthOf(structure);
  const scale = BOND_PX / length;
  const step = STEP_BONDS * length;
  /* the plane is about the middle of the atoms, both rounded to steps, so it moves only now and then as they change */
  const xs = atoms.map(atom => atom.x);
  const ys = atoms.map(atom => atom.y);
  const about = (values: readonly number[], least: number): [number, number] => {
    if (!values.length) {
      return [-least / 2, least / 2];
    }
    const low = Math.min(...values);
    const high = Math.max(...values);
    const middle = Math.round((low + high) / 2 / step) * step;
    const half = Math.max(least / 2, Math.ceil(Math.max(high - middle, middle - low) / step) * step + step / 2);
    return [middle - half, middle + half];
  };
  const [left, right] = about(xs, LEAST.width / scale);
  const [bottom, top] = about(ys, LEAST.height / scale);
  const frame = { scale, left, top };
  const drawing: Drawing = {
    width: (right - left) * scale,
    height: (top - bottom) * scale,
    scale,
    left,
    top,
    atoms: [],
    bonds: [],
    molecules: [],
    atomAt: new Map(),
  };
  for (const molecule of structure.molecules) {
    const neighbours = neighboursOf(molecule);
    const placed = new Map(molecule.atoms.map(atom => [atom.id, toPlane(frame, atom)]));
    const labelledAtoms = new Set<string>();
    for (const atom of molecule.atoms) {
      const at = present(placed.get(atom.id), 'placed.get(atom.id)');
      const key = atomKey(molecule.id, atom.id);
      const around = (neighbours.get(atom.id) ?? []).map(id => placed.get(id)).filter((one): one is Point => !!one);
      const shows = hasLabel(molecule, atom);
      if (shows) {
        labelledAtoms.add(atom.id);
      }
      const label = shows ? labelOf(molecule, atom, at, around) : { parts: [], x0: at.x };
      const drawn: DrawnAtom = {
        key,
        molecule: molecule.id,
        atom,
        x: at.x,
        y: at.y,
        parts: label.parts,
        x0: label.x0,
        colour: colourOf(atom.element),
        ...(problems.has(key) ? { problem: present(problems.get(key), 'problems.get(key)') } : {}),
      };
      drawing.atoms.push(drawn);
      drawing.atomAt.set(key, drawn);
    }
    for (const bond of molecule.bonds) {
      const a = placed.get(bond.from);
      const b = placed.get(bond.to);
      if (!a || !b) {
        continue;
      }
      const ringIds = bond.order === 2 || bond.order === 'A' ? smallestRingOf(molecule, bond, neighbours) : undefined;
      const ring = ringIds?.length
        ? centroidOf(ringIds.map(id => present(placed.get(id), 'placed.get(id)')).filter(Boolean))
        : undefined;
      const others = [
        ...(neighbours.get(bond.from) ?? []).filter(id => id !== bond.to),
        ...(neighbours.get(bond.to) ?? []).filter(id => id !== bond.from),
      ]
        .map(id => placed.get(id))
        .filter((one): one is Point => !!one);
      drawing.bonds.push({
        key: bondKey(molecule.id, bond.id),
        molecule: molecule.id,
        bond,
        hit: { x1: a.x, y1: a.y, x2: b.x, y2: b.y },
        ...bondLines(bond, a, b, { a: labelledAtoms.has(bond.from), b: labelledAtoms.has(bond.to) }, ring, others),
      });
    }
    if (molecule.atoms.length) {
      const points = [...placed.values()];
      const [minX, maxX] = [Math.min(...points.map(p => p.x)), Math.max(...points.map(p => p.x))];
      const [minY, maxY] = [Math.min(...points.map(p => p.y)), Math.max(...points.map(p => p.y))];
      drawing.molecules.push({
        key: moleculeKey(molecule.id),
        molecule,
        x: (minX + maxX) / 2,
        y: maxY + 30,
        ...(molecule.title ? { title: molecule.title } : {}),
        formula: `${formulaOf(molecule)} · ${molarMassOf(molecule).toFixed(2)} g/mol`,
        box: { x: minX - 12, y: minY - 12, width: maxX - minX + 24, height: maxY - minY + 24 },
      });
    }
  }
  return drawing;
}

/** The point of the plane a bond drawn from an atom towards the pointer ends at: one bond long, in the nearest of
    twelve directions (every 30 degrees), as structure editors snap a bond that is drawn by hand. */
export function snapped(from: Point, pointer: Point): Point {
  const angle = Math.atan2(pointer.y - from.y, pointer.x - from.x);
  const turned = Math.round(angle / (Math.PI / 6)) * (Math.PI / 6);
  return { x: from.x + Math.cos(turned) * BOND_PX, y: from.y + Math.sin(turned) * BOND_PX };
}
