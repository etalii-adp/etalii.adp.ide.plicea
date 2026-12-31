/* How a drawing of Scribbles is shared by a collaboration (spec 102): its objects as its file holds them, each written
   as the line its file holds it on, and the text of its file as what a guest is welcomed with and what a guest's page
   reads. Nothing here reads a disk, draws, or knows a network. */
import type { ScribblesObject, ScribblesDocument } from '../../document';
import type { SharedForm } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { objectsWithNotes } from '../../../../../../core/platform/service/notes/collaborate';
import type { Lines, SharedObject } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { lineOfObject, objectOfLine, readScribbles, writeScribbles } from '../../disk/disk';

/* the objects of a drawing of Scribbles, as its file holds them */
const OBJECT_LINES: Lines = {
  lineOf: object => lineOfObject(object as ScribblesObject),
  objectOf: line => objectOfLine(line),
};

/* what is shared of a drawing: its objects and the notes beside them */
const objects = objectsWithNotes<ScribblesDocument, SharedObject>({
  lines: OBJECT_LINES,
  sharedOf: doc => ({ objects: doc.objects }),
  docOf: ({ objects }) => ({ objects: objects as ScribblesObject[] }),
});
export const LINES: Lines = objects.lines;
const textOf: SharedForm['pageText'] = (identity, shared) => writeScribbles(identity, objects.docOf(shared));

export const form: SharedForm = {
  kind: 'knowledge-scribbles',
  fileKind: 'adp/knowledge-scribbles@0.0.1',
  called: 'drawing',
  lines: LINES,
  docOf: shared => objects.docOf(shared),
  rewrite: doc => !!doc && !!objects.rewrite?.(doc as ScribblesDocument),
  sharedOf: doc => objects.sharedOf((doc as ScribblesDocument | null) ?? { objects: [] }),
  welcomeText: textOf,
  welcomed: text => {
    const read = readScribbles(text);
    return 'error' in read ? read : { identity: read.identity, shared: objects.sharedOf(read.drawing) };
  },
  pageText: textOf,
  pageDoc: text => {
    const read = readScribbles(text);
    return 'error' in read ? read : { doc: read.drawing };
  },
};
