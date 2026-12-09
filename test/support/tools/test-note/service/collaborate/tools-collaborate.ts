/* How a test note is shared by a collaboration: its notes, each as the line its file holds it on. */
import type { SharedForm } from '../../../../../../src/core/storage/collaborate/forms';
import type { TestNote, TestNoteDocument } from '../../tools-document';
import { lineOfNote, noteOfLine, readTestNote, writeTestNote } from '../../disk/tools-disk';

export const form: SharedForm = {
  kind: 'testnote',
  fileKind: 'adp/test-note@0.0.1',
  called: 'test note',
  lines: { lineOf: note => lineOfNote(note as TestNote), objectOf: noteOfLine },
  sharedOf: doc => (doc as TestNoteDocument | null) ?? { objects: [] },
  docOf: shared => shared,
  welcomeText: (identity, shared) => writeTestNote(identity, shared as TestNoteDocument),
  welcomed: text => {
    const read = readTestNote(text);
    return 'error' in read ? read : { identity: read.identity, shared: read.document };
  },
  pageText: (identity, shared) => writeTestNote(identity, shared as TestNoteDocument),
  pageDoc: text => {
    const read = readTestNote(text);
    return 'error' in read ? read : { doc: read.document };
  },
};
