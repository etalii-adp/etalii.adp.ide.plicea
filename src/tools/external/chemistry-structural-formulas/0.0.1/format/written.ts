/* Writes a changed formula into the text of its CML file, and leaves every other byte as it was. */
import type { CmlArray, CmlDocument, CmlMolecule, Span } from './read';
import type { Atom, Molecule, Structure } from './model';
import {
  type Splice,
  applied,
  arraysXml,
  atomAttributes,
  atomWas,
  atomXml,
  bondAttributes,
  bondXml,
  cmlOf,
  endOf,
  escaped,
  indentOf,
  moleculeXml,
  removedSpan,
  stepOf,
  tagSplices,
} from './write';
import { present } from '../../../../../core/platform/present';
import { readCml } from './read-cml';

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
