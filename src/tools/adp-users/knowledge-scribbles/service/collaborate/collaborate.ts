/* How a drawing of Scribbles is shared by a collaboration (spec 102): its objects as its file holds them, each written
   as the line its file holds it on, and the text of its file as what a guest is welcomed with and what a guest's page
   reads. Nothing here reads a disk, draws, or knows a network. */
import type { ScribblesObject, ScribblesDocument } from '../../../../ide/ide-hierarchy/service/public';
import type { SharedForm } from '../../../../ide/ide-collaboration/public';
import type { Lines } from '../../../../ide/ide-collaboration/public';
import { lineOfObject, objectOfLine, readScribbles, writeScribbles } from '../../disk/disk';

/* the objects of a drawing of Scribbles, as its file holds them */
export const LINES: Lines = {
  lineOf: object => lineOfObject(object as ScribblesObject),
  objectOf: line => objectOfLine(line),
};

export const form: SharedForm = {
  kind: 'scribbles',
  fileKind: 'adp/knowledge-scribbles@0.0.1',
  called: 'drawing',
  lines: LINES,
  sharedOf: doc => (doc as ScribblesDocument | null) ?? { objects: [] },
  docOf: shared => shared,
  welcomeText: (identity, shared) => writeScribbles(identity, shared as ScribblesDocument),
  welcomed: text => {
    const read = readScribbles(text);
    return 'error' in read ? read : { identity: read.identity, shared: read.drawing };
  },
  pageText: (identity, shared) => writeScribbles(identity, shared as ScribblesDocument),
  pageDoc: text => {
    const read = readScribbles(text);
    return 'error' in read ? read : { doc: read.drawing };
  },
};
