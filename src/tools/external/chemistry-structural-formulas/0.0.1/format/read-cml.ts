/* Reads a CML file into its molecules, with what cannot be read of it. */
import {
  type CmlDocument,
  type CmlFault,
  type CmlMolecule,
  type OpenBond,
  type OpenMolecule,
  type Span,
  atomOf,
  attributesOf,
  bondOf,
  compactAtoms,
  compactBonds,
  localOf,
  placeOf,
} from './read';
import { SaxesParser, type SaxesTagNS } from 'saxes';
import { nonEmpty } from '../../../../../core/platform/present';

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
        key: nonEmpty(id) ?? molecule.key,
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
