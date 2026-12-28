/* A structural formula as the designer reads it whenever it is drawn: the document of its text, the structure in it
   with every atom given a place (an atom its file places nowhere is placed as a chemist would draw it, and keeps its
   mark unplaced until it is written), and what is wrong in it. The last text read is kept, so that the many draws of
   one text (a hover, a selection, another's pointer) read it once. */
import { readCml } from '../format/read-cml';
import type { CmlDocument } from '../format/read';
import { bondLengthOf, structureOf, type Structure } from '../format/model';
import { placeMissing } from '../format/place-missing';
import { findingsOf, type CmlFinding } from '../format/findings';
import { written } from '../format/written';
import { settle } from '../format/edit/parts';

export interface Read {
  text: string;
  document: CmlDocument;
  /* the structure as it is drawn: every atom has a place */
  structure: Structure;
  findings: CmlFinding[];
}

let last: Read | undefined;

/** A text read, placed and checked; the same answer for the same text as the time before. */
export function readOf(text: string): Read {
  if (last?.text === text) {
    return last;
  }
  const document = readCml(text);
  const structure = structureOf(document);
  const length = bondLengthOf(structure);
  for (const molecule of structure.molecules) {
    placeMissing(molecule, length);
  }
  last = { text, document, structure, findings: findingsOf(document) };
  return last;
}

/** Changes the text of a structural formula by an operation on its structure, and answers the text it is then with
    what the operation answered. The structure the operation is given is read anew, with every atom placed, so that
    what it writes has every atom where it was drawn. A file that is not well-formed is not changed: it is said why. */
export function edited<R>(text: string, operation: (structure: Structure) => R): { text: string; made: R } {
  const document = readCml(text);
  if (document.fault) {
    throw new Error(`The file is not well-formed XML (${document.fault.message}), so it is changed in its text only.`);
  }
  const structure = structureOf(document);
  settle(structure);
  const made = operation(structure);
  return { text: written(document, structure), made };
}

/** What an error that refused something says. */
export const saidOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));
