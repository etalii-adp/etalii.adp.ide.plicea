/* What the Toolbox offers a structural formula, after the palettes of the structure editors chemists use (XDrawChem,
   JChemPaint, Molsketch, JME, ChemDraw, MarvinSketch, ChemDoodle, ChemSketch): the ways Select and Erase; the common
   elements, each placed with a click, set on an atom that is clicked, or bonded to an atom it is dragged from; the bonds
   (single, double, triple, wedge, hash), which a click on an atom sprouts in the direction with the most room, a click
   on a bond gives its order (again: the next order), and a drag from an atom draws; the rings, fused on a bond that is
   clicked and hung on an atom; the groups chemists add most (methyl to phenyl, as ChemDraw's and MarvinSketch's
   abbreviations), each from its SMILES; whole molecules to start from, a library as Molsketch and ChemSketch keep one;
   and the charges, which a click puts on an atom. What each does is said in format/edit.ts. */
import type { ToolboxEntry, ToolboxGroup } from '../../../../../core/client/common/tool/kit';
import { SELECT } from '../../../../../core/client/common/tool/kit';
import type { BondOrder } from '../format/read';

export const ERASE = 'erase';

/* what a way of the Toolbox is, by its id: atom:C, bond:2, bond:W, ring:6, ring:benzene, group:methyl, molecule:caffeine,
   charge:+ */
export type WayOf =
  | { what: 'select' }
  | { what: 'erase' }
  | { what: 'atom'; element: string }
  | { what: 'bond'; order: BondOrder; stereo?: 'W' | 'H' }
  | { what: 'ring'; size: number; aromatic: boolean }
  | { what: 'group'; smiles: string; label: string }
  | { what: 'molecule'; smiles: string; label: string }
  | { what: 'charge'; by: 1 | -1 };

/* the elements the Toolbox offers, with the keys that choose them, or set them on an atom the pointer is over */
export const ELEMENTS: ReadonlyArray<{ symbol: string; name: string; key: string }> = [
  { symbol: 'C', name: 'Carbon', key: 'c' },
  { symbol: 'H', name: 'Hydrogen', key: 'h' },
  { symbol: 'N', name: 'Nitrogen', key: 'n' },
  { symbol: 'O', name: 'Oxygen', key: 'o' },
  { symbol: 'S', name: 'Sulfur', key: 's' },
  { symbol: 'P', name: 'Phosphorus', key: 'p' },
  { symbol: 'F', name: 'Fluorine', key: 'f' },
  { symbol: 'Cl', name: 'Chlorine', key: 'l' },
  { symbol: 'Br', name: 'Bromine', key: 'b' },
  { symbol: 'I', name: 'Iodine', key: 'i' },
  { symbol: 'B', name: 'Boron', key: '' },
  { symbol: 'Si', name: 'Silicon', key: '' },
  { symbol: 'Li', name: 'Lithium', key: '' },
  { symbol: 'Na', name: 'Sodium', key: '' },
  { symbol: 'K', name: 'Potassium', key: '' },
  { symbol: 'Mg', name: 'Magnesium', key: '' },
];

export const BONDS: ReadonlyArray<{ id: string; label: string; order: BondOrder; stereo?: 'W' | 'H'; key: string }> = [
  { id: 'bond:1', label: 'Single bond', order: 1, key: '1' },
  { id: 'bond:2', label: 'Double bond', order: 2, key: '2' },
  { id: 'bond:3', label: 'Triple bond', order: 3, key: '3' },
  { id: 'bond:W', label: 'Wedge bond', order: 1, stereo: 'W', key: 'w' },
  { id: 'bond:H', label: 'Hash bond', order: 1, stereo: 'H', key: 'q' },
];

export const RINGS: ReadonlyArray<{ id: string; label: string; size: number; aromatic: boolean }> = [
  { id: 'ring:benzene', label: 'Benzene', size: 6, aromatic: true },
  { id: 'ring:3', label: 'Cyclopropane', size: 3, aromatic: false },
  { id: 'ring:4', label: 'Cyclobutane', size: 4, aromatic: false },
  { id: 'ring:5', label: 'Cyclopentane', size: 5, aromatic: false },
  { id: 'ring:6', label: 'Cyclohexane', size: 6, aromatic: false },
  { id: 'ring:7', label: 'Cycloheptane', size: 7, aromatic: false },
  { id: 'ring:8', label: 'Cyclooctane', size: 8, aromatic: false },
];

/* the groups, each from its SMILES, written from the atom it is bonded by */
export const GROUPS: ReadonlyArray<{ id: string; label: string; smiles: string }> = [
  { id: 'group:methyl', label: 'Methyl (CH3)', smiles: 'C' },
  { id: 'group:ethyl', label: 'Ethyl (C2H5)', smiles: 'CC' },
  { id: 'group:isopropyl', label: 'Isopropyl', smiles: 'C(C)C' },
  { id: 'group:tert-butyl', label: 'tert-Butyl', smiles: 'C(C)(C)C' },
  { id: 'group:hydroxyl', label: 'Hydroxyl (OH)', smiles: 'O' },
  { id: 'group:methoxy', label: 'Methoxy (OCH3)', smiles: 'OC' },
  { id: 'group:amino', label: 'Amino (NH2)', smiles: 'N' },
  { id: 'group:carboxyl', label: 'Carboxyl (COOH)', smiles: 'C(=O)O' },
  { id: 'group:aldehyde', label: 'Aldehyde (CHO)', smiles: 'C=O' },
  { id: 'group:acetyl', label: 'Acetyl', smiles: 'C(=O)C' },
  { id: 'group:ester', label: 'Methyl ester', smiles: 'C(=O)OC' },
  { id: 'group:amide', label: 'Amide (CONH2)', smiles: 'C(=O)N' },
  { id: 'group:nitro', label: 'Nitro (NO2)', smiles: '[N+](=O)[O-]' },
  { id: 'group:nitrile', label: 'Nitrile (CN)', smiles: 'C#N' },
  { id: 'group:trifluoromethyl', label: 'Trifluoromethyl', smiles: 'C(F)(F)F' },
  { id: 'group:sulfonyl', label: 'Sulfonic acid', smiles: 'S(=O)(=O)O' },
  { id: 'group:phenyl', label: 'Phenyl', smiles: 'c1ccccc1' },
];

/* the molecules to start from: some every chemist knows, and the ones of the energy examples */
export const MOLECULES: ReadonlyArray<{ id: string; label: string; smiles: string }> = [
  { id: 'molecule:water', label: 'Water', smiles: 'O' },
  { id: 'molecule:methane', label: 'Methane', smiles: 'C' },
  { id: 'molecule:ethanol', label: 'Ethanol', smiles: 'CCO' },
  { id: 'molecule:acetic-acid', label: 'Acetic acid', smiles: 'CC(=O)O' },
  { id: 'molecule:acetone', label: 'Acetone', smiles: 'CC(=O)C' },
  { id: 'molecule:benzene', label: 'Benzene', smiles: 'c1ccccc1' },
  { id: 'molecule:toluene', label: 'Toluene', smiles: 'Cc1ccccc1' },
  { id: 'molecule:phenol', label: 'Phenol', smiles: 'Oc1ccccc1' },
  { id: 'molecule:pyridine', label: 'Pyridine', smiles: 'c1ccncc1' },
  { id: 'molecule:naphthalene', label: 'Naphthalene', smiles: 'c1ccc2ccccc2c1' },
  { id: 'molecule:glucose', label: 'Glucose (open chain)', smiles: 'OCC(O)C(O)C(O)C(O)C=O' },
  { id: 'molecule:glycine', label: 'Glycine', smiles: 'NCC(=O)O' },
  { id: 'molecule:urea', label: 'Urea', smiles: 'NC(=O)N' },
  { id: 'molecule:aspirin', label: 'Aspirin', smiles: 'CC(=O)Oc1ccccc1C(=O)O' },
  { id: 'molecule:caffeine', label: 'Caffeine', smiles: 'Cn1cnc2c1c(=O)n(C)c(=O)n2C' },
  { id: 'molecule:carbon-dioxide', label: 'Carbon dioxide', smiles: 'O=C=O' },
  { id: 'molecule:ammonia', label: 'Ammonia', smiles: 'N' },
];

export const CHARGES: ReadonlyArray<{ id: string; label: string; by: 1 | -1; key: string }> = [
  { id: 'charge:+', label: 'Positive charge', by: 1, key: '+' },
  { id: 'charge:-', label: 'Negative charge', by: -1, key: '-' },
];

/** What a way of the Toolbox does, by its id; none for an id that is no way of it. */
export function wayOf(id: string | undefined): WayOf | undefined {
  if (!id || id === SELECT) {
    return { what: 'select' };
  }
  if (id === ERASE) {
    return { what: 'erase' };
  }
  const [what, rest] = [id.slice(0, id.indexOf(':')), id.slice(id.indexOf(':') + 1)];
  if (what === 'atom') {
    return { what: 'atom', element: rest };
  }
  if (what === 'bond') {
    const bond = BONDS.find(one => one.id === id);
    return bond && { what: 'bond', order: bond.order, ...(bond.stereo ? { stereo: bond.stereo } : {}) };
  }
  if (what === 'ring') {
    const ring = RINGS.find(one => one.id === id);
    return ring && { what: 'ring', size: ring.size, aromatic: ring.aromatic };
  }
  if (what === 'group') {
    const group = GROUPS.find(one => one.id === id);
    return group && { what: 'group', smiles: group.smiles, label: group.label };
  }
  if (what === 'molecule') {
    const molecule = MOLECULES.find(one => one.id === id);
    return molecule && { what: 'molecule', smiles: molecule.smiles, label: molecule.label };
  }
  if (what === 'charge') {
    return { what: 'charge', by: rest === '-' ? -1 : 1 };
  }
  return undefined;
}

/* how the ways are worked with on the plane, said with their names where the pointer rests */
export const SELECT_HINT =
  'Click an atom, a bond or a molecule\u2019s name to select it, Shift-click to add to the selection, drag over the empty plane to select with a frame, double-click an atom to select its molecule, and drag what is selected to move it. With the pointer over an atom, a letter sets its element (C, N, O, S, P, F, H, I, L for Cl, B for Br), 1, 2 or 3 adds a bond from it and + or - charges it; over a bond, 1, 2 or 3 sets its order';
export const ERASE_HINT = 'Click an atom or a bond to take it away; an atom takes its bonds with it';

/* the ways to work that the editor itself offers, beside the entries of the Toolbox that are drawn on the plane */
export const WAYS: readonly ToolboxGroup[] = [
  {
    title: 'Tools',
    two: true,
    entries: [
      { id: SELECT, label: 'Select', icon: 'cursor', colour: 'muted', key: 'V', hint: SELECT_HINT },
      { id: ERASE, label: 'Erase', icon: 'x', colour: 'red', key: 'E', hint: ERASE_HINT },
    ],
  },
];

/* what each entry of a group says of itself, beside its drawing, which the template adds */
export type Entry = Omit<ToolboxEntry, 'drawing'> & { look: Look };
/* what an entry's drawing shows: a symbol in its colour, a bond, a ring, or a word */
export type Look =
  | { symbol: string; colour: string }
  | { bond: BondOrder; stereo?: 'W' | 'H' }
  | { ring: number; aromatic: boolean }
  | { word: string; colour: string };

/** The groups of the Toolbox, each entry with what its drawing shows. */
export function entryGroups(
  colourOf: (symbol: string) => string,
): ReadonlyArray<{ title: string; folded?: boolean; entries: Entry[] }> {
  return [
    {
      title: 'Atoms',
      entries: ELEMENTS.map(element => ({
        id: `atom:${element.symbol}`,
        label: `${element.name} (${element.symbol})`,
        key: element.key ? element.key.toUpperCase() : undefined,
        hint: `Click the plane to put ${element.name.toLowerCase()} there, click an atom to make it ${element.name.toLowerCase()} (again: to bond one to it), or drag from an atom to bond one to it`,
        draws: 'place' as const,
        look: { symbol: element.symbol, colour: colourOf(element.symbol) },
      })),
    },
    {
      title: 'Bonds',
      entries: BONDS.map(bond => ({
        id: bond.id,
        label: bond.label,
        key: bond.key.toUpperCase(),
        hint: bond.stereo
          ? `Click a bond to make it a ${bond.stereo === 'W' ? 'wedge' : 'hash'} (again: the other way round), click an atom to add one from it, or drag from an atom`
          : 'Click an atom to add a bond from it in the direction with the most room, click a bond to give it this order (again: the next order), drag from an atom to draw one, or click the plane for two atoms with a bond',
        draws: 'place' as const,
        look: { bond: bond.order, ...(bond.stereo ? { stereo: bond.stereo } : {}) },
      })),
    },
    {
      title: 'Rings',
      entries: RINGS.map(ring => ({
        id: ring.id,
        label: ring.label,
        hint: 'Click a bond to fuse the ring on it, click an atom to add it there, or click the plane to put it down alone',
        draws: 'place' as const,
        look: { ring: ring.size, aromatic: ring.aromatic },
      })),
    },
    {
      title: 'Groups',
      folded: true,
      entries: GROUPS.map(group => ({
        id: group.id,
        label: group.label,
        hint: 'Click an atom to bond the group to it, or click the plane to put it down alone',
        draws: 'place' as const,
        look: { word: group.label.replace(/ \(.*\)$/, '').slice(0, 3), colour: 'var(--teal)' },
      })),
    },
    {
      title: 'Molecules',
      folded: true,
      entries: MOLECULES.map(molecule => ({
        id: molecule.id,
        label: molecule.label,
        hint: 'Click the plane to put the molecule there',
        draws: 'place' as const,
        look: { word: molecule.label.slice(0, 3), colour: 'var(--blue)' },
      })),
    },
    {
      title: 'Charges',
      folded: true,
      entries: CHARGES.map(charge => ({
        id: charge.id,
        label: charge.label,
        key: charge.key,
        hint: `Click an atom to ${charge.by > 0 ? 'raise' : 'lower'} its charge by one`,
        draws: 'place' as const,
        look: { word: charge.by > 0 ? '⊕' : '⊖', colour: charge.by > 0 ? 'var(--blue)' : 'var(--red)' },
      })),
    },
  ];
}

/* the element a key sets on an atom the pointer is over */
export const elementOfKey = (key: string): string | undefined =>
  ELEMENTS.find(element => element.key && element.key === key.toLowerCase())?.symbol;

/** The corners of a regular polygon of size corners around a centre, the first at the top, as an svg's points. */
export function ringPoints(size: number, cx: number, cy: number, radius: number): string {
  return Array.from({ length: size }, (_, i) => {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / size;
    return `${(cx + Math.cos(angle) * radius).toFixed(2)},${(cy + Math.sin(angle) * radius).toFixed(2)}`;
  }).join(' ');
}
