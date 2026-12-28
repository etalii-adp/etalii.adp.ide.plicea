/* A test note as its .adp holds it: what identifies it, and each note on a line of its own under notes, as
   `  - { id: <id>, text: "<text>" }`. */
import { parseDocument, type Node } from 'yaml';
import {
  IDENTITY,
  identityLines,
  identityOf,
  type DocumentIdentity,
} from '../../../../../../src/tools/ide/ide-hierarchy/0.0.1/disk/public';
import {
  list,
  once,
  pairsOf,
  quoted,
  text,
  word,
} from '../../../../../../src/tools/ide/ide-settings/0.0.1/disk/public';
import type { DiskForm, FormRead } from '../../../../../../src/core/platform/disk';
import type { TestNote, TestNoteDocument } from '../document';
import { nth } from '../../../../../../src/core/platform/present';

/* the line a note is written as */
export const lineOfNote = (note: TestNote): string => `  - { id: ${word(note.id)}, text: ${quoted(note.text)} }`;
const noteOf = (node: Node | null, what: string): TestNote => {
  const keys = once(pairsOf(node, what), what, ['id', 'text']);
  return { id: text(keys.get('id'), `${what}, id`), text: text(keys.get('text'), `${what}, text`) };
};
/* a note from its line; nothing where the line is not one */
export function noteOfLine(line: string): TestNote | undefined {
  if (!/^ {2}- \{ .* \}$/.test(line)) {
    return undefined;
  }
  try {
    const document = parseDocument(line.slice(4), { schema: 'core', version: '1.2' });
    return document.errors.length ? undefined : noteOf(document.contents, 'The note');
  } catch {
    return undefined;
  }
}

/* Reads the document of the test note tool from its YAML, or says why it cannot. */
export function readTestNote(source: string): FormRead<TestNoteDocument> {
  try {
    const document = parseDocument(source, { uniqueKeys: false, schema: 'core', version: '1.2' });
    if (document.errors.length) {
      return { error: `It is not YAML: ${nth(document.errors, 0).message.split('\n')[0]}` };
    }
    if (document.contents == null) {
      return { error: 'It is empty.' };
    }
    const pairs = pairsOf(document.contents, 'The file');
    const identity = identityOf(
      once(
        pairs.filter(([key]) => key !== 'notes'),
        'The file',
        IDENTITY,
      ),
      source,
    );
    const notes = pairs
      .filter(([key]) => key === 'notes')
      .flatMap(([, value]) => (value == null ? [] : list(value, 'notes')))
      .map((node, at) => noteOf(node, `Note ${at + 1}`));
    return { identity, document: { objects: notes } };
  } catch (error) {
    return { error: (error as Error).message };
  }
}

/* Writes the document of the test note tool as YAML. */
export function writeTestNote(identity: DocumentIdentity, document: TestNoteDocument): string {
  const lines = identityLines(identity);
  if (document.objects.length) {
    lines.push('notes:', ...document.objects.map(lineOfNote));
  }
  return lines.join('\n') + '\n';
}

export const form: DiskForm<TestNoteDocument> = {
  read: readTestNote,
  write: writeTestNote,
  empty: () => ({ objects: [] }),
};
