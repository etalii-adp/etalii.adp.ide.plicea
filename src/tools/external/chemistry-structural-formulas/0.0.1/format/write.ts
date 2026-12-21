/* A structure written back into the text of its CML file (model.ts), as splices of that text alone: an atom or a bond
   that changed has the attributes that changed set where they are written, one that was added is written as the last
   of its array with the indentation of its siblings, and one that was taken away is taken out with its line. A molecule
   that was added is written whole before the end of the root, and one taken away is taken out. Everything else of the
   file, its comments, names, properties and foreign elements, stays byte for byte as it was. An array in CML's compact
   form is written anew, in the full form, once anything of it changed. */
import { newShortGuidBeside } from '../../../../../core/platform/ids';
import { readCml, type Attribute, type CmlArray, type CmlDocument, type CmlMolecule, type Span } from './read';
import type { Atom, Bond, Molecule, Structure } from './model';
import { present } from '../../../../../core/platform/present';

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
function indentOf(text: string, offset: number): string {
  const start = text.lastIndexOf('\n', offset - 1) + 1;
  return present(/^[ \t]*/.exec(text.slice(start)), '/^[ \\t]*/.exec(text.slice(start))')[0];
}
/* the line ending the text uses */
const endOf = (text: string): string => (text.includes('\r\n') ? '\r\n' : '\n');
/* one step of indentation as the file indents: what its second level has more than its first, else two spaces */
function stepOf(text: string): string {
  const found = /\n([ \t]+)<[^/!?]/.exec(text);
  return found ? present(found[1], 'found[1]').slice(0, Math.min(present(found[1], 'found[1]').length, 4)) : '  ';
}

/* the attributes of an atom as CML writes them, in its order, with nothing for what it does not have */
function atomAttributes(atom: Atom): Array<[string, string | undefined]> {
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
function bondAttributes(bond: Bond): Array<[string, string | undefined]> {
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
function arraysXml(molecule: Molecule, indent: string, step: string, eol: string): string {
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
  return `<?xml version="1.0" encoding="UTF-8"?>\n<cml xmlns="${'http://www.xml-cml.org/schema'}">\n${body ? body + '\n' : ''}</cml>\n`;
}

/* The splices that set attributes of a start tag to what they are now: one that is written and changed has its value
   replaced, one written and now none is taken out with the space before it, and those not written yet are added at
   the end of the tag, in one splice. */
function tagSplices(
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
function removedSpan(text: string, span: Span): Splice {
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
function atomWas(read: CmlMolecule['atoms'][number]): (name: string) => string | undefined {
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
function bondWas(read: CmlMolecule['bonds'][number]): (name: string) => string | undefined {
  return name => {
    if (name === 'id') {
      return read.id;
    }
    if (name === 'atomRefs2') {
      return `${read.from} ${read.to}`;
    }
    if (name === 'order') {
      return read.unknownOrder ?? String(read.order);
    }
    return undefined;
  };
}

/* whether an atom is written as the model has it */
const sameAtom = (read: CmlMolecule['atoms'][number], atom: Atom): boolean => {
  const was = atomWas(read);
  return atomAttributes(atom).every(([name, value]) => value === was(name));
};

/* where something new is added to an array: after its last child, or after its start tag; and the indentation of its
   children */
function arrayEnd(text: string, array: CmlArray, last: Span | undefined, step: string): { at: number; indent: string } {
  if (last) {
    return { at: last.end, indent: indentOf(text, last.start) };
  }
  return { at: array.tag.end, indent: indentOf(text, array.tag.start) + step };
}

/* the splices of one molecule that was in the file and still is */
function moleculeSplices(text: string, read: CmlMolecule, now: Molecule, step: string, eol: string): Splice[] {
  const splices: Splice[] = [];
  /* its title */
  const titled = read.attributes.find(one => one.name === 'title');
  const wasTitle = titled?.value ?? read.name;
  if ((now.title ?? undefined) !== wasTitle && !(now.title === read.name && !titled)) {
    splices.push(
      ...tagSplices(text, read.tag, read.attributes, [['title', now.title || undefined]], () => titled?.value),
    );
  }
  const readAtoms = new Map(read.atoms.map(atom => [atom.key, atom]));
  const readBonds = new Map(read.bonds.map(bond => [bond.key, bond]));
  const nowAtoms = new Set(now.atoms.map(atom => atom.id));
  const nowBonds = new Set(now.bonds.map(bond => bond.id));
  const atomsChanged =
    now.atoms.length !== read.atoms.length ||
    now.atoms.some(
      (atom, at) => read.atoms[at]?.key !== atom.id || !sameAtom(present(read.atoms[at], 'read.atoms[at]'), atom),
    );
  const bondsChanged =
    now.bonds.length !== read.bonds.length ||
    now.bonds.some((bond, at) => {
      const was = read.bonds[at];
      return (
        !was ||
        was.key !== bond.id ||
        was.from !== bond.from ||
        was.to !== bond.to ||
        (was.unknownOrder === undefined && was.order !== bond.order) ||
        (was.stereo ?? '') !== (bond.stereo ?? '')
      );
    });
  if (!atomsChanged && !bondsChanged) {
    return splices;
  }
  const compact = !!read.atomArray?.compact || !!read.bondArray?.compact;
  const indent = indentOf(text, read.tag.start) + step;
  if (compact) {
    /* the arrays are written anew in the full form, in the place of the first and with the second taken out */
    const first = read.atomArray ?? present(read.bondArray, 'read.bondArray');
    splices.push({
      start: first.span.start,
      end: first.span.end,
      text: arraysXml(now, indentOf(text, first.span.start), step, eol).trimStart(),
    });
    if (read.atomArray && read.bondArray) {
      splices.push(removedSpan(text, read.bondArray.span));
    }
    return splices;
  }
  /* atoms: taken away, changed, added */
  if (atomsChanged) {
    for (const atom of read.atoms) {
      if (!nowAtoms.has(atom.key) && atom.span) {
        splices.push(removedSpan(text, atom.span));
      }
    }
    for (const atom of now.atoms) {
      const was = readAtoms.get(atom.id);
      if (was?.tag && !sameAtom(was, atom)) {
        splices.push(...tagSplices(text, was.tag, was.attributes, atomAttributes(atom), atomWas(was)));
      }
    }
  }
  const newAtoms = now.atoms.filter(atom => !readAtoms.has(atom.id));
  const newBonds = now.bonds.filter(bond => !readBonds.has(bond.id));
  /* bonds: taken away, changed */
  if (bondsChanged) {
    for (const bond of read.bonds) {
      if (!nowBonds.has(bond.key) && bond.span) {
        splices.push(removedSpan(text, bond.span));
      }
    }
    for (const bond of now.bonds) {
      const was = readBonds.get(bond.id);
      if (!was?.tag || !was.span) {
        continue;
      }
      const attributes = bondAttributes(bond);
      if (was.unknownOrder !== undefined && was.order === bond.order) {
        attributes.splice(2, 1);
      }
      splices.push(...tagSplices(text, was.tag, was.attributes, attributes, bondWas(was)));
      if ((was.stereo ?? '') === (bond.stereo ?? '')) {
        continue;
      }
      if (was.stereoSpan && !bond.stereo) {
        splices.push(removedSpan(text, was.stereoSpan));
      } else if (was.stereoSpan) {
        splices.push({
          ...was.stereoSpan,
          text: `<bondStereo>${escaped(present(bond.stereo, 'bond.stereo'))}</bondStereo>`,
        });
      } else {
        const inside = text.slice(was.tag.start, was.tag.end);
        if (inside.endsWith('/>')) {
          let at = was.tag.end - 2;
          while (at > was.tag.start && /[ \t]/.test(present(text[at - 1], 'text[at - 1]'))) {
            at--;
          }
          splices.push({
            start: at,
            end: was.tag.end,
            text: `><bondStereo>${escaped(present(bond.stereo, 'bond.stereo'))}</bondStereo></bond>`,
          });
        } else {
          splices.push({
            start: was.tag.end,
            end: was.tag.end,
            text: `<bondStereo>${escaped(present(bond.stereo, 'bond.stereo'))}</bondStereo>`,
          });
        }
      }
    }
  }
  /* what is added goes at the end of its array; an array that is not there is written after the one before it, or at
     the end of the molecule */
  const lines = (indentation: string, xmls: readonly string[]): string =>
    xmls.map(xml => `${eol}${indentation}${xml}`).join('');
  const added = (
    array: CmlArray | undefined,
    last: Span | undefined,
    xmls: readonly string[],
    name: string,
  ): Splice | string => {
    if (!xmls.length) {
      return '';
    }
    if (array && array.close) {
      const { at, indent: inner } = arrayEnd(text, array, last, step);
      return { start: at, end: at, text: lines(inner, xmls) };
    }
    if (array) {
      /* a self-closing array becomes one with an end tag */
      const own = indentOf(text, array.tag.start);
      let at = array.tag.end - 2;
      while (at > array.tag.start && /[ \t]/.test(present(text[at - 1], 'text[at - 1]'))) {
        at--;
      }
      return { start: at, end: array.tag.end, text: `>${lines(own + step, xmls)}${eol}${own}</${name}>` };
    }
    return `${eol}${indent}<${name}>${lines(indent + step, xmls)}${eol}${indent}</${name}>`;
  };
  const lastAtom =
    [...read.atoms].reverse().find(atom => atom.span && nowAtoms.has(atom.key))?.span ?? read.atoms.at(-1)?.span;
  const lastBond =
    [...read.bonds].reverse().find(bond => bond.span && nowBonds.has(bond.key))?.span ?? read.bonds.at(-1)?.span;
  const atomsAdded = added(read.atomArray, lastAtom, newAtoms.map(atomXml), 'atomArray');
  const bondsAdded = added(read.bondArray, lastBond, newBonds.map(bondXml), 'bondArray');
  /* arrays that are new are written together: after the atomArray where it is there, else at the end of the molecule */
  const fresh = (typeof atomsAdded === 'string' ? atomsAdded : '') + (typeof bondsAdded === 'string' ? bondsAdded : '');
  for (const one of [atomsAdded, bondsAdded]) {
    if (typeof one !== 'string') {
      splices.push(one);
    }
  }
  if (fresh) {
    if (typeof atomsAdded === 'string' && atomsAdded) {
      /* both arrays new, or only the atoms', which goes before the bondArray */
      const before = read.bondArray?.span.start;
      if (before !== undefined && !bondsAdded) {
        const lineStart = text.lastIndexOf('\n', before - 1) + 1;
        splices.push({ start: lineStart, end: lineStart, text: fresh.slice(eol.length) + eol });
      } else {
        splices.push(endOfMolecule(text, read, fresh, eol));
      }
    } else if (read.atomArray) {
      splices.push({ start: read.atomArray.span.end, end: read.atomArray.span.end, text: fresh });
    } else {
      splices.push(endOfMolecule(text, read, fresh, eol));
    }
  }
  return splices;
}

/* what is written at the end of a molecule, before its end tag, or in the place of the /> that ends it */
function endOfMolecule(text: string, read: CmlMolecule, fresh: string, eol: string): Splice {
  const own = indentOf(text, read.tag.start);
  if (read.close) {
    const lineStart = text.lastIndexOf('\n', read.close.start - 1) + 1;
    const onItsOwn = /^[ \t]*$/.test(text.slice(lineStart, read.close.start));
    return onItsOwn
      ? {
          start: lineStart - (text[lineStart - 2] === '\r' ? 2 : 1),
          end: lineStart - (text[lineStart - 2] === '\r' ? 2 : 1),
          text: fresh,
        }
      : { start: read.close.start, end: read.close.start, text: `${fresh}${eol}${own}` };
  }
  let at = read.tag.end - 2;
  while (at > read.tag.start && /[ \t]/.test(present(text[at - 1], 'text[at - 1]'))) {
    at--;
  }
  return { start: at, end: read.tag.end, text: `>${fresh}${eol}${own}</molecule>` };
}

/** The text of a CML file with a structure written into it: what changed of it, as splices of the text it was read
    from. A text that holds no element yet is written whole. */
export function written(document: CmlDocument, now: Structure): string {
  const text = document.text;
  if (!document.root) {
    return cmlOf(now);
  }
  const eol = endOf(text);
  const step = stepOf(text);
  const splices: Splice[] = [];
  const read = new Map(document.molecules.map(molecule => [molecule.key, molecule]));
  const kept = new Set(now.molecules.map(molecule => molecule.id));
  /* a molecule written inside one taken away goes with it */
  const gone = document.molecules.filter(molecule => !kept.has(molecule.key));
  const goneKeys = new Set(gone.map(molecule => molecule.key));
  for (const molecule of gone) {
    if (!molecule.within || !goneKeys.has(molecule.within)) {
      splices.push(removedSpan(text, molecule.span));
    }
  }
  for (const molecule of now.molecules) {
    const was = read.get(molecule.id);
    if (was) {
      splices.push(...moleculeSplices(text, was, molecule, step, eol));
    }
  }
  const added = now.molecules.filter(molecule => !read.has(molecule.id));
  if (added.length) {
    /* at the end of the root, or, where the root is a molecule, inside it */
    const rootClose = document.root.close;
    const rootIndent = indentOf(text, document.root.tag.start);
    const xml = added.map(molecule => moleculeXml(molecule, rootIndent + step, step, eol)).join(eol);
    if (rootClose) {
      const lineStart = text.lastIndexOf('\n', rootClose.start - 1) + 1;
      if (/^[ \t]*$/.test(text.slice(lineStart, rootClose.start)) && lineStart > 0) {
        splices.push({ start: lineStart, end: lineStart, text: xml + eol });
      } else {
        splices.push({ start: rootClose.start, end: rootClose.start, text: `${eol}${xml}${eol}${rootIndent}` });
      }
    } else {
      let at = document.root.tag.end - 2;
      while (at > document.root.tag.start && /[ \t]/.test(present(text[at - 1], 'text[at - 1]'))) {
        at--;
      }
      splices.push({
        start: at,
        end: document.root.tag.end,
        text: `>${eol}${xml}${eol}${rootIndent}</${present(text.slice(document.root.tag.start + 1).match(/^[^\s/>]+/), 'text.slice(document.root.tag.start + 1).match(/^[^\\s/>]+/)')[0]}>`,
      });
    }
  }
  return applied(text, splices);
}

/** The text with a structure written into it, read from that text first. */
export const writtenInto = (text: string, now: Structure): string => written(readCml(text), now);
