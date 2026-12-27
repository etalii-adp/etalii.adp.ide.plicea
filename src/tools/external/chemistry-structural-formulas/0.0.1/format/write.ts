/* A structure written back into the text of its CML file (model.ts), as splices of that text alone: an atom or a bond
   that changed has the attributes that changed set where they are written, one that was added is written as the last
   of its array with the indentation of its siblings, and one that was taken away is taken out with its line. A molecule
   that was added is written whole before the end of the root, and one taken away is taken out. Everything else of the
   file, its comments, names, properties and foreign elements, stays byte for byte as it was. An array in CML's compact
   form is written anew, in the full form, once anything of it changed. */
import { present } from '../../../../../core/platform/present';
import { newShortGuidBeside } from '../../../../../core/platform/ids';
import type { Atom, Bond, Molecule, Structure } from './model';
import { CML_NAMESPACE, type Attribute, type CmlMolecule, type Span } from './read';

/* what replaces the text from start up to end */
export interface Splice {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}
/** The text with every splice made, from the last to the first so that the places of the others stay what they named. */
export function applied(text: string, splices: readonly Splice[]): string {
  const ordered = splices
    .map((splice, at) => ({ splice, at }))
    .sort((a, b) => b.splice.start - a.splice.start || b.splice.end - a.splice.end || b.at - a.at);
  let now = text;
  for (const { splice } of ordered) {
    now = now.slice(0, splice.start) + splice.text + now.slice(splice.end);
  }
  return now;
}

const ESCAPES: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
/* a value as it is written between double quotes */
export const escaped = (value: string): string =>
  value.replace(/[&<>"]/g, found => present(ESCAPES[found], 'ESCAPES[found]'));

/* the ids made for what is added: a letter for what it is (an id of XML starts with a letter) and a ShortGuid, as
   every id of Plicea (src/core/platform/ids.ts) */
export const newAtomId = (taken: Iterable<string>): string => 'a' + newShortGuidBeside(stripped(taken, 'a'));
export const newBondId = (taken: Iterable<string>): string => 'b' + newShortGuidBeside(stripped(taken, 'b'));
export const newMoleculeId = (taken: Iterable<string>): string => 'm' + newShortGuidBeside(stripped(taken, 'm'));
const stripped = (taken: Iterable<string>, letter: string): string[] =>
  [...taken].flatMap(id => (id.startsWith(letter) ? [id.slice(1)] : []));

/* a coordinate as it is written: four places after the point at the most */
export const coordinate = (value: number): string => {
  const rounded = Math.round(value * 1e4) / 1e4;
  return String(Object.is(rounded, -0) ? 0 : rounded);
};

/* the white space a line starts with, of the line an offset is on */
export function indentOf(text: string, offset: number): string {
  const start = text.lastIndexOf('\n', offset - 1) + 1;
  return present(/^[ \t]*/.exec(text.slice(start)), '/^[ \\t]*/.exec(text.slice(start))')[0];
}
/* the line ending the text uses */
export const endOf = (text: string): string => (text.includes('\r\n') ? '\r\n' : '\n');
/* one step of indentation as the file indents: what its second level has more than its first, else two spaces */
export function stepOf(text: string): string {
  const found = /\n([ \t]+)<[^/!?]/.exec(text);
  return found ? present(found[1], 'found[1]').slice(0, Math.min(present(found[1], 'found[1]').length, 4)) : '  ';
}

/* the attributes of an atom as CML writes them, in its order, with nothing for what it does not have */
export function atomAttributes(atom: Atom): Array<[string, string | undefined]> {
  return [
    ['id', atom.id],
    ['elementType', atom.element],
    /* an atom its file gives no place keeps having none until the designer placed it */
    ['x2', atom.unplaced ? undefined : coordinate(atom.x)],
    ['y2', atom.unplaced ? undefined : coordinate(atom.y)],
    ['formalCharge', atom.charge ? String(atom.charge) : undefined],
    ['isotopeNumber', atom.isotope ? String(atom.isotope) : undefined],
    ['hydrogenCount', atom.hydrogens !== undefined ? String(atom.hydrogens) : undefined],
    ['spinMultiplicity', atom.radical ? String(atom.radical) : undefined],
  ];
}
const ORDER_WRITTEN = (order: Bond['order']): string => String(order);
/* The attributes of a bond as the file writes them. */
export function bondAttributes(bond: Bond): Array<[string, string | undefined]> {
  return [
    ['id', bond.id.startsWith('@') ? undefined : bond.id],
    ['atomRefs2', `${bond.from} ${bond.to}`],
    ['order', ORDER_WRITTEN(bond.order)],
  ];
}
const attributesWritten = (all: ReadonlyArray<[string, string | undefined]>): string =>
  all.flatMap(([name, value]) => (value === undefined ? [] : [` ${name}="${escaped(value)}"`])).join('');

/** An atom as an element of CML. */
export const atomXml = (atom: Atom): string => `<atom${attributesWritten(atomAttributes(atom))}/>`;
/** A bond as an element of CML, with its bondStereo where it has stereo. */
export const bondXml = (bond: Bond): string =>
  bond.stereo
    ? `<bond${attributesWritten(bondAttributes(bond))}><bondStereo>${escaped(bond.stereo)}</bondStereo></bond>`
    : `<bond${attributesWritten(bondAttributes(bond))}/>`;
/** The arrays of a molecule, each atom and bond on a line of its own at an indentation. */
export function arraysXml(molecule: Molecule, indent: string, step: string, eol: string): string {
  const lines: string[] = [];
  lines.push(`${indent}<atomArray>`);
  for (const atom of molecule.atoms) {
    lines.push(`${indent}${step}${atomXml(atom)}`);
  }
  lines.push(`${indent}</atomArray>`);
  if (molecule.bonds.length) {
    lines.push(`${indent}<bondArray>`);
    for (const bond of molecule.bonds) {
      lines.push(`${indent}${step}${bondXml(bond)}`);
    }
    lines.push(`${indent}</bondArray>`);
  }
  return lines.join(eol);
}
/** A molecule as an element of CML, at an indentation. */
export function moleculeXml(molecule: Molecule, indent = '', step = '  ', eol = '\n'): string {
  const head = `${indent}<molecule${attributesWritten([
    ['id', molecule.id.startsWith('@') ? undefined : molecule.id],
    ['title', molecule.title],
  ])}>`;
  return [head, arraysXml(molecule, indent + step, step, eol), `${indent}</molecule>`].join(eol);
}
/** A whole CML file of a structure. */
export function cmlOf(structure: Structure): string {
  const body = structure.molecules.map(molecule => moleculeXml(molecule, '  ', '  ', '\n')).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<cml xmlns="${CML_NAMESPACE}">\n${body ? body + '\n' : ''}</cml>\n`;
}

/* The splices that set attributes of a start tag to what they are now: one that is written and changed has its value
   replaced, one written and now none is taken out with the space before it, and those not written yet are added at
   the end of the tag, in one splice. */
export function tagSplices(
  text: string,
  tag: Span,
  written: readonly Attribute[],
  now: ReadonlyArray<[string, string | undefined]>,
  was: (name: string) => string | undefined,
): Splice[] {
  const splices: Splice[] = [];
  let added = '';
  for (const [name, value] of now) {
    if (value === was(name)) {
      continue;
    }
    const there = written.find(one => one.name === name);
    if (value === undefined) {
      if (!there) {
        continue;
      }
      let start = there.span.start;
      while (start > tag.start && /[ \t\r\n]/.test(present(text[start - 1], 'text[start - 1]'))) {
        start--;
      }
      splices.push({ start, end: there.span.end, text: '' });
    } else if (there) {
      splices.push({ start: there.valueSpan.start, end: there.valueSpan.end, text: escaped(value) });
    } else {
      added += ` ${name}="${escaped(value)}"`;
    }
  }
  if (added) {
    const inside = text.slice(tag.start, tag.end);
    let at = tag.start + inside.length - (inside.endsWith('/>') ? 2 : 1);
    while (at > tag.start && /[ \t]/.test(present(text[at - 1], 'text[at - 1]'))) {
      at--;
    }
    splices.push({ start: at, end: at, text: added });
  }
  return splices;
}

/** An element taken out, and with it its line where it is the only thing on it. */
export function removedSpan(text: string, span: Span): Splice {
  const lineStart = text.lastIndexOf('\n', span.start - 1) + 1;
  const before = text.slice(lineStart, span.start);
  const lineEnd = text.indexOf('\n', span.end);
  const after = text.slice(span.end, lineEnd < 0 ? text.length : lineEnd);
  if (/^[ \t]*$/.test(before) && /^[ \t\r]*$/.test(after)) {
    return { start: lineStart, end: lineEnd < 0 ? text.length : lineEnd + 1, text: '' };
  }
  return { start: span.start, end: span.end, text: '' };
}

/* the value an attribute of an atom or bond had as the file wrote it, in the terms the model writes it in */
export function atomWas(read: CmlMolecule['atoms'][number]): (name: string) => string | undefined {
  const values: Record<string, string | undefined> = {
    id: read.id,
    elementType: read.element,
    x2: read.x !== undefined && !read.from3d ? coordinate(read.x) : undefined,
    y2: read.y !== undefined && !read.from3d ? coordinate(read.y) : undefined,
    formalCharge: read.charge ? String(read.charge) : undefined,
    isotopeNumber: read.isotope ? String(read.isotope) : undefined,
    hydrogenCount: read.hydrogens !== undefined ? String(read.hydrogens) : undefined,
    spinMultiplicity: read.radical ? String(read.radical) : undefined,
  };
  /* a value the file writes otherwise than the model would, but means the same, is left as it is */
  return name => {
    const written = read.attributes.find(one => one.name === name)?.value;
    if (written !== undefined && (name === 'x2' || name === 'y2')) {
      return coordinate(Number(written));
    }
    if (name === 'formalCharge' && written !== undefined && Number(written) === 0) {
      return undefined;
    }
    if (name === 'isotopeNumber' && written === undefined) {
      return values.isotopeNumber;
    }
    return values[name];
  };
}
