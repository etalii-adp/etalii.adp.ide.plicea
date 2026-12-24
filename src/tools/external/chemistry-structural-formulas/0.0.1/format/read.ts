/* A file of Chemical Markup Language (CML) as the designer reads it: its molecules, each with its atoms and the bonds
   between them, and where each of them is written in the text, so that every change is a splice of that text alone
   (write.ts). Read with saxes, which says where a text stops being well-formed XML: such a text is a fault at its line
   and column, and the designer keeps showing the last structure it could read.

   CML writes the atoms of a molecule in its atomArray and its bonds in its bondArray, each as an element of its own
   (<atom id="a1" elementType="C" x2="0" y2="0"/>, <bond atomRefs2="a1 a2" order="2"/>), or, in its compact form, as
   lists in the attributes of the array itself (<atomArray atomID="a1 a2" elementType="C O"/>). Both are read. An atom
   has its place in two dimensions (x2, y2), or else in three (x3, y3), which are drawn seen from above; one with
   neither is placed by the designer. What CML holds beside atoms and bonds (names, properties, reactions, spectra,
   foreign elements) is kept in the text and never read, but for a molecule's name. */
import { SaxesParser, type SaxesTagNS } from 'saxes';
import { present } from '../../../../../core/platform/present';

/* the namespace of CML, which a file may or may not name */
export const CML_NAMESPACE = 'http://www.xml-cml.org/schema';

/* where something is in the text, as offsets into it: from start, up to end */
export interface Span {
  readonly start: number;
  readonly end: number;
}
/* an attribute as written, with where its value is between its quotes and where the whole of it is */
export interface Attribute {
  readonly name: string;
  readonly value: string;
  readonly span: Span;
  readonly valueSpan: Span;
}
/* where something starts, by line and column from 1 */
export interface Place {
  readonly line: number;
  readonly column: number;
}

/* the order of a bond: single, double, triple, or aromatic (CML's A) */
export type BondOrder = 1 | 2 | 3 | 'A';

export interface CmlAtom extends Place {
  /* its id, or @ and its place in its molecule from 1 where it has none */
  readonly key: string;
  readonly id?: string;
  /* its element as written (elementType); 'R' and the like are no element and are said in the Problems */
  readonly element: string;
  /* its place in two dimensions, as written: x2 and y2, else x3 and y3; none where it has neither */
  readonly x?: number;
  readonly y?: number;
  /* whether its place was read from x3 and y3, which CML keeps apart from x2 and y2 */
  readonly from3d?: boolean;
  readonly charge?: number;
  readonly isotope?: number;
  /* the hydrogens it carries as its hydrogenCount says, where it says it */
  readonly hydrogens?: number;
  /* its spin multiplicity: 2 for a radical (a doublet), 3 for a carbene (a triplet) */
  readonly radical?: number;
  /* the whole of it in the file, its start tag, and its attributes as written; none in the compact form */
  readonly span?: Span;
  readonly tag?: Span;
  readonly attributes: readonly Attribute[];
}
export interface CmlBond extends Place {
  /* its id, or @ and its place in its molecule from 1 where it has none */
  readonly key: string;
  readonly id?: string;
  /* the atoms it joins, by their ids (atomRefs2) */
  readonly from: string;
  readonly to: string;
  readonly order: BondOrder;
  /* the order as written, where it is no order of CML */
  readonly unknownOrder?: string;
  /* its stereo as its bondStereo says: W for a wedge, H for a hash, C and T for cis and trans */
  readonly stereo?: string;
  /* where its bondStereo is written */
  readonly stereoSpan?: Span;
  readonly span?: Span;
  readonly tag?: Span;
  readonly attributes: readonly Attribute[];
}
/* an atomArray or a bondArray: its start tag, the whole of it, its end tag where it has one, and whether its atoms or
   bonds are written in its own attributes (the compact form) */
export interface CmlArray {
  readonly tag: Span;
  readonly span: Span;
  readonly close?: Span;
  readonly compact: boolean;
}
export interface CmlMolecule extends Place {
  /* its id, or @ and its place in the file from 1 where it has none */
  readonly key: string;
  readonly id?: string;
  /* its title attribute, and else its first name element */
  readonly title?: string;
  readonly name?: string;
  readonly atoms: readonly CmlAtom[];
  readonly bonds: readonly CmlBond[];
  readonly atomArray?: CmlArray;
  readonly bondArray?: CmlArray;
  readonly span: Span;
  readonly tag: Span;
  readonly close?: Span;
  readonly attributes: readonly Attribute[];
  /* the key of the molecule it is written inside, where it is */
  readonly within?: string;
}
/* where a text stops being well-formed XML */
export interface CmlFault extends Place {
  readonly message: string;
}
export interface CmlDocument {
  readonly text: string;
  /* the root element: its local name, start tag, end tag and attributes */
  readonly root?: { readonly name: string; readonly tag: Span; readonly close?: Span; readonly namespace?: string };
  readonly molecules: readonly CmlMolecule[];
  readonly fault?: CmlFault;
}

/* the attributes of a start tag as written, with where each is */
const ATTRIBUTE = /(?<![^\s=/>"'])([^\s=/>"']+)\s*=\s*("([^"]*)"|'([^']*)')/g;
/* The attributes of an XML tag of a CML text, each with where its name and value are. */
export function attributesOf(text: string, tag: Span): Attribute[] {
  const inside = text.slice(tag.start, tag.end);
  const found: Attribute[] = [];
  ATTRIBUTE.lastIndex = 0;
  for (let match = ATTRIBUTE.exec(inside); match; match = ATTRIBUTE.exec(inside)) {
    const start = tag.start + match.index;
    const quoted = present(match[2], 'match[2]');
    const valueStart = start + match[0].length - quoted.length + 1;
    found.push({
      name: present(match[1], 'match[1]'),
      value: unescaped(match[3] ?? match[4] ?? ''),
      span: { start, end: start + match[0].length },
      valueSpan: { start: valueStart, end: valueStart + quoted.length - 2 },
    });
  }
  return found;
}
const ENTITIES: Readonly<Record<string, string>> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const unescaped = (value: string): string =>
  value.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|lt|gt|amp|quot|apos);/g, (_, name: string) =>
    name.startsWith('#x')
      ? String.fromCodePoint(Number.parseInt(name.slice(2), 16))
      : name.startsWith('#')
        ? String.fromCodePoint(Number.parseInt(name.slice(1), 10))
        : present(ENTITIES[name], 'ENTITIES[name]'),
  );

/* the line and column of an offset, from 1 */
export function placeOf(text: string, offset: number): Place {
  let line = 1;
  let start = 0;
  for (let at = text.indexOf('\n'); at >= 0 && at < offset; at = text.indexOf('\n', at + 1)) {
    line++;
    start = at + 1;
  }
  return { line, column: offset - start + 1 };
}

/* the order of a bond as CML writes it: 1, 2, 3 or A, and the older S, D and T */
const ORDERS: Readonly<Record<string, BondOrder>> = {
  '1': 1,
  S: 1,
  '2': 2,
  D: 2,
  '3': 3,
  T: 3,
  A: 'A',
  a: 'A',
  s: 1,
  d: 2,
  t: 3,
};
export const orderOf = (written: string | undefined): BondOrder | undefined =>
  written === undefined ? 1 : ORDERS[written.trim()];

const numberOf = (said: string | undefined): number | undefined => {
  if (said === undefined || !said.trim()) {
    return undefined;
  }
  const found = Number(said);
  return Number.isFinite(found) ? found : undefined;
};
const wholeOf = (said: string | undefined): number | undefined => {
  const found = numberOf(said);
  return found !== undefined && Number.isInteger(found) ? found : undefined;
};
const localOf = (tag: { name: string; local?: string }): string => tag.local ?? tag.name.replace(/^.*:/, '');

/* an atom from what is said of it, by its name */
function atomOf(
  value: (name: string) => string | undefined,
  key: string,
  place: Place,
  written: Pick<CmlAtom, 'span' | 'tag' | 'attributes'>,
): CmlAtom {
  const id = value('id');
  let x = numberOf(value('x2'));
  let y = numberOf(value('y2'));
  let from3d = false;
  if (x === undefined || y === undefined) {
    x = numberOf(value('x3'));
    y = numberOf(value('y3'));
    from3d = x !== undefined && y !== undefined;
  }
  const charge = wholeOf(value('formalCharge'));
  const isotope = wholeOf(value('isotopeNumber') ?? value('isotope'));
  const hydrogens = wholeOf(value('hydrogenCount'));
  const radical = wholeOf(value('spinMultiplicity'));
  return {
    key: id || key,
    ...(id ? { id } : {}),
    element: value('elementType')?.trim() ?? '',
    ...(x !== undefined && y !== undefined ? { x, y } : {}),
    ...(from3d ? { from3d } : {}),
    ...(charge ? { charge } : {}),
    ...(isotope ? { isotope } : {}),
    ...(hydrogens !== undefined ? { hydrogens } : {}),
    ...(radical && radical > 1 ? { radical } : {}),
    ...written,
    ...place,
  };
}

/* a bond from what is said of it, by its name */
function bondOf(
  value: (name: string) => string | undefined,
  key: string,
  place: Place,
  written: Pick<CmlBond, 'span' | 'tag' | 'attributes' | 'stereo' | 'stereoSpan'>,
): CmlBond {
  const id = value('id');
  const refs = (value('atomRefs2') ?? `${value('atomRef1') ?? ''} ${value('atomRef2') ?? ''}`).trim().split(/\s+/);
  const said = value('order');
  const order = orderOf(said);
  return {
    key: id || key,
    ...(id ? { id } : {}),
    from: refs[0] ?? '',
    to: refs[1] ?? '',
    order: order ?? 1,
    ...(order === undefined ? { unknownOrder: said } : {}),
    ...written,
    ...place,
  };
}

/* what is being read of a molecule until its end tag */
interface OpenMolecule {
  key: string;
  attributes: Attribute[];
  tag: Span;
  place: Place;
  atoms: CmlAtom[];
  bonds: CmlBond[];
  atomArray?: CmlArray;
  bondArray?: CmlArray;
  name?: string;
  within?: string;
}
/* what is being read of a bond until its end tag: its bondStereo */
interface OpenBond {
  value: (name: string) => string | undefined;
  key: string;
  place: Place;
  tag: Span;
  attributes: Attribute[];
  stereo?: string;
  stereoSpan?: Span;
}

/* the atoms of an atomArray in its compact form, from the lists in its attributes */
function compactAtoms(attributes: readonly Attribute[], place: Place, count: number): CmlAtom[] {
  const lists = new Map(attributes.map(one => [one.name, one.value.trim().split(/\s+/)]));
  const ids = lists.get('atomID') ?? lists.get('atomId') ?? [];
  const elements = lists.get('elementType') ?? [];
  const length = Math.max(ids.length, elements.length);
  const atoms: CmlAtom[] = [];
  for (let at = 0; at < length; at++) {
    const value = (name: string): string | undefined =>
      name === 'id' ? ids[at] : (lists.get(name === 'isotope' ? 'isotopeNumber' : name)?.[at] ?? undefined);
    atoms.push(atomOf(value, `@${count + at + 1}`, place, { attributes: [] }));
  }
  return atoms;
}
/* the bonds of a bondArray in its compact form */
function compactBonds(attributes: readonly Attribute[], place: Place, count: number): CmlBond[] {
  const lists = new Map(attributes.map(one => [one.name, one.value.trim().split(/\s+/)]));
  const firsts = lists.get('atomRef1') ?? [];
  const seconds = lists.get('atomRef2') ?? [];
  const bonds: CmlBond[] = [];
  for (let at = 0; at < Math.min(firsts.length, seconds.length); at++) {
    const value = (name: string): string | undefined =>
      name === 'atomRefs2'
        ? `${firsts[at]} ${seconds[at]}`
        : (lists.get(name === 'id' ? 'bondID' : name)?.[at] ?? undefined);
    bonds.push(bondOf(value, `@${count + at + 1}`, place, { attributes: [] }));
  }
  return bonds;
}

/** What a CML file holds, from its text. A text that is not well-formed is a fault, with what was read before it. */
export function readCml(text: string): CmlDocument {
  const parser = new SaxesParser({ xmlns: true, position: true });
  const molecules: CmlMolecule[] = [];
  const stack: OpenMolecule[] = [];
  /* the names of the elements open, from the root */
  const open: string[] = [];
  let root: { name: string; tag: Span; close?: Span; namespace?: string } | undefined;
  let bond: OpenBond | undefined;
  /* the array being read: whose atoms or bonds are counted where */
  let array: { kind: 'atomArray' | 'bondArray'; tag: Span; compact: boolean } | undefined;
  let naming: { molecule: OpenMolecule; text: string } | undefined;
  let stereoText: { start: number; text: string } | undefined;
  let fault: CmlFault | undefined;
  let faultAt = Infinity;
  let tagStart = 0;
  parser.on('error', error => {
    if (fault) {
      return;
    }
    fault = { message: error.message.replace(/^\d+:\d+: /, ''), line: parser.line, column: parser.column };
    faultAt = parser.position;
  });
  parser.on('opentagstart', tag => {
    tagStart = parser.position - tag.name.length - 2;
  });
  parser.on('opentag', (tag: SaxesTagNS) => {
    if (fault) {
      return;
    }
    const span = { start: tagStart, end: parser.position };
    const local = localOf(tag);
    open.push(local);
    if (open.length === 1) {
      root = { name: local, tag: span, ...(tag.uri ? { namespace: tag.uri } : {}) };
    }
    const molecule = stack.at(-1);
    const parent = open.at(-2);
    if (local === 'molecule') {
      const count = molecules.length + stack.length + 1;
      stack.push({
        key: `@${count}`,
        attributes: attributesOf(text, span),
        tag: span,
        place: placeOf(text, span.start),
        atoms: [],
        bonds: [],
        ...(molecule ? { within: molecule.key } : {}),
      });
      return;
    }
    if (!molecule) {
      return;
    }
    if ((local === 'atomArray' || local === 'bondArray') && parent === 'molecule') {
      const attributes = attributesOf(text, span);
      const place = placeOf(text, span.start);
      const compact =
        local === 'atomArray'
          ? attributes.some(one => one.name === 'elementType' || one.name === 'atomID')
          : attributes.some(one => one.name === 'atomRef1');
      array = { kind: local, tag: span, compact };
      if (compact && local === 'atomArray') {
        molecule.atoms.push(...compactAtoms(attributes, place, molecule.atoms.length));
      }
      if (compact && local === 'bondArray') {
        molecule.bonds.push(...compactBonds(attributes, place, molecule.bonds.length));
      }
      return;
    }
    if (local === 'atom' && parent === 'atomArray' && array?.kind === 'atomArray') {
      const attributes = attributesOf(text, span);
      const value = (name: string): string | undefined => attributes.find(one => one.name === name)?.value;
      const atom = atomOf(value, `@${molecule.atoms.length + 1}`, placeOf(text, span.start), {
        tag: span,
        span,
        attributes,
      });
      molecule.atoms.push(atom);
      return;
    }
    if (local === 'bond' && parent === 'bondArray' && array?.kind === 'bondArray') {
      const attributes = attributesOf(text, span);
      bond = {
        value: name => attributes.find(one => one.name === name)?.value,
        key: `@${molecule.bonds.length + 1}`,
        place: placeOf(text, span.start),
        tag: span,
        attributes,
      };
      return;
    }
    if (local === 'bondStereo' && bond && parent === 'bond') {
      stereoText = { start: span.start, text: '' };
      return;
    }
    if (local === 'name' && parent === 'molecule' && molecule.name === undefined) {
      naming = { molecule, text: '' };
    }
  });
  parser.on('text', said => {
    if (fault) {
      return;
    }
    if (stereoText) {
      stereoText.text += said;
    }
    if (naming) {
      naming.text += said;
    }
  });
  parser.on('closetag', tag => {
    if (fault) {
      return;
    }
    const local = open.pop();
    const end = parser.position;
    const close = tag.isSelfClosing ? undefined : { start: end - tag.name.length - 3, end };
    if (open.length === 0 && root) {
      if (close) {
        root.close = close;
      }
    }
    const molecule = stack.at(-1);
    if (local === 'molecule' && molecule) {
      stack.pop();
      const value = (name: string): string | undefined => molecule.attributes.find(one => one.name === name)?.value;
      const id = value('id');
      const title = value('title');
      molecules.push({
        key: id || molecule.key,
        ...(id ? { id } : {}),
        ...(title !== undefined ? { title } : {}),
        ...(molecule.name !== undefined ? { name: molecule.name } : {}),
        atoms: molecule.atoms,
        bonds: molecule.bonds,
        ...(molecule.atomArray ? { atomArray: molecule.atomArray } : {}),
        ...(molecule.bondArray ? { bondArray: molecule.bondArray } : {}),
        span: { start: molecule.tag.start, end },
        tag: molecule.tag,
        ...(close ? { close } : {}),
        attributes: molecule.attributes,
        ...(molecule.within ? { within: molecule.within } : {}),
        ...molecule.place,
      });
      return;
    }
    if (!molecule) {
      return;
    }
    if ((local === 'atomArray' || local === 'bondArray') && array?.kind === local && open.at(-1) === 'molecule') {
      molecule[local] = {
        tag: array.tag,
        span: { start: array.tag.start, end },
        ...(close ? { close } : {}),
        compact: array.compact,
      };
      array = undefined;
      return;
    }
    if (local === 'bondStereo' && stereoText && bond) {
      bond.stereo = stereoText.text.trim();
      bond.stereoSpan = { start: stereoText.start, end };
      stereoText = undefined;
      return;
    }
    if (local === 'bond' && bond) {
      molecule.bonds.push(
        bondOf(bond.value, bond.key, bond.place, {
          tag: bond.tag,
          span: { start: bond.tag.start, end },
          attributes: bond.attributes,
          ...(bond.stereo ? { stereo: bond.stereo } : {}),
          ...(bond.stereoSpan ? { stereoSpan: bond.stereoSpan } : {}),
        }),
      );
      bond = undefined;
      return;
    }
    if (local === 'atom') {
      /* an atom with children ends here: its span reaches its end tag */
      const atom = molecule.atoms.at(-1);
      if (atom?.tag && atom.span && atom.span.end <= atom.tag.end && !tag.isSelfClosing) {
        molecule.atoms[molecule.atoms.length - 1] = { ...atom, span: { start: atom.tag.start, end } };
      }
      return;
    }
    if (local === 'name' && naming) {
      naming.molecule.name = naming.text.trim();
      naming = undefined;
    }
  });
  try {
    parser.write(text).close();
  } catch (error) {
    if (!fault) {
      const message = error instanceof Error ? error.message.replace(/^\d+:\d+: /, '') : String(error);
      fault = { message, line: parser.line, column: parser.column };
    }
  }
  if (!root && !fault) {
    fault = { message: 'The file holds no element.', line: 1, column: 1 };
  }
  /* a molecule is listed where it ends; they are kept in the order they start in */
  const whole = molecules.filter(one => one.span.end < faultAt).sort((a, b) => a.span.start - b.span.start);
  return {
    text,
    ...(root ? { root } : {}),
    molecules: whole,
    ...(fault ? { fault } : {}),
  };
}
