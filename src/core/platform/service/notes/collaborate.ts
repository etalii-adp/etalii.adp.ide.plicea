/* How the notes of a diagram (src/core/platform/notes/notes.ts) are shared by a collaboration (etalii.adp spec 102): each
   an object of its own beside those of the diagram, known by its id, so that two people move or type in two notes at
   once. A tool says how its own objects are shared and nothing of its notes: sharedWithNotes adds them. A document that
   is a text keeps its notes in the text, which is shared as it is. */
import type { JsonKind, Lines, PartsKind, Shared, SharedObject, Sharing, SharingKit } from '../sharing';
import type { KeptNote, Noted } from '../../notes/notes';
import { newShortGuid } from '../../ids';

/* a note as a shared object: `note.` and its id */
type NoteObject = KeptNote & SharedObject;
const MARK = 'note.';
const ID = /^[A-Za-z0-9_-]{1,59}$/;
const MOST_TEXT = 100_000;
const KEYS = ['id', 'text', 'colour', 'x', 'y', 'width', 'height', 'author', 'addedAt'] as const;

const isNote = (object: SharedObject): object is NoteObject => object.id.startsWith(MARK);
const isText = (value: unknown): boolean => typeof value === 'string' && value.length <= MOST_TEXT;
const isNumber = (value: unknown): boolean => typeof value === 'number' && Number.isFinite(value);

/* a note as one line: its members in one order, so that the same note is the same line */
const lineOf = (note: NoteObject): string => JSON.stringify(note, [...KEYS]);
/* the note a line holds, where it holds one */
function noteOfLine(line: string): NoteObject | undefined {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return undefined;
  }
  const note = value as Partial<Record<string, unknown>>;
  const fits =
    typeof note.id === 'string' &&
    note.id.startsWith(MARK) &&
    ID.test(note.id.slice(MARK.length)) &&
    Object.keys(note).every(key => (KEYS as readonly string[]).includes(key)) &&
    [note.text, note.colour].every(isText) &&
    [note.author, note.addedAt].every(one => one === undefined || isText(one)) &&
    [note.x, note.y, note.width, note.height].every(isNumber);
  return fits ? (value as NoteObject) : undefined;
}

/* the notes of a document, each with an id it can be shared by */
function withIds(notes: readonly KeptNote[]): KeptNote[] {
  const taken = new Set<string>();
  return notes.map(note => {
    const id = ID.test(note.id) && !taken.has(note.id) ? note.id : newShortGuid();
    taken.add(id);
    return { ...note, id };
  });
}
const needIds = (notes: readonly KeptNote[]): boolean => withIds(notes).some((note, at) => note.id !== notes[at]?.id);

/* the objects of the diagram itself, without its notes */
const without = <O extends SharedObject>(shared: Shared<O>): Shared<O> => ({
  objects: shared.objects.filter(object => !isNote(object)),
});
const notesIn = (shared: Shared): NoteObject[] => shared.objects.filter(isNote);

/* notes among the objects of a diagram, which only the lines of its notes read */
const among = <O extends SharedObject>(own: Shared<O>, notes: readonly SharedObject[]): Shared<O> => ({
  objects: [...own.objects, ...(notes as readonly O[])],
});

function linesWithNotes<O extends SharedObject>(lines: Lines<O>): Lines<O> {
  const { settled, sent, merged } = lines;
  return {
    lineOf: object => (isNote(object) ? lineOf(object) : lines.lineOf(object)),
    objectOf: line => (line.startsWith(`{"id":"${MARK}`) ? (noteOfLine(line) as O | undefined) : lines.objectOf(line)),
    ...(settled
      ? {
          settled: document => among(settled(without(document)), notesIn(document)),
        }
      : {}),
    ...(sent ? { sent: (object, before) => (isNote(object) ? object : sent(object, before)) } : {}),
    ...(merged ? { merged: (held, incoming) => (isNote(incoming) ? incoming : merged(held, incoming)) } : {}),
  };
}

/** What a tool says of how its document is shared as objects. */
type ObjectsKind<D, O extends SharedObject> = Pick<JsonKind<D, O>, 'lines' | 'sharedOf' | 'docOf' | 'rewrite'>;

/** How a document is shared as objects, with its notes. */
export const objectsWithNotes = <D, O extends SharedObject>(kind: ObjectsKind<D, O>): ObjectsKind<D, O> => ({
  lines: linesWithNotes(kind.lines),
  sharedOf: (doc, before) =>
    among(
      kind.sharedOf(doc, before && without(before)),
      withIds((doc as Noted).notes ?? []).map(note => ({ ...note, id: MARK + note.id })),
    ),
  docOf: shared => {
    const notes = notesIn(shared).map(note => ({ ...note, id: note.id.slice(MARK.length) }));
    return { ...kind.docOf(without(shared)), ...(notes.length ? { notes } : {}) };
  },
  rewrite: doc => !!kind.rewrite?.(doc) || needIds((doc as Noted).notes ?? []),
});

/* the list the notes are parts of, where a document is shared as its parts */
const LIST = 'free-notes';
const partsWithNotes = <D>(kind: PartsKind<D>): PartsKind<D> => ({
  ...kind,
  partsOf: doc => [
    ...kind.partsOf(doc),
    ...withIds((doc as Noted).notes ?? []).map(note => ({ list: LIST, key: note.id, value: note })),
  ],
  docOf: parts => {
    const notes = parts.filter(part => part.list === LIST).map(part => part.value as KeptNote);
    return { ...kind.docOf(parts.filter(part => part.list !== LIST)), ...(notes.length ? { notes } : {}) };
  },
});

const kitWithNotes = (kit: SharingKit): SharingKit => ({
  ...kit,
  jsonForm: kind => kit.jsonForm({ ...kind, ...objectsWithNotes(kind) }),
  partsForm: kind => kit.partsForm(partsWithNotes(kind)),
});
/** How a tool shares its document, with its notes, where it is made with what collaborate hands it. A form a tool made
    itself holds its notes already (objectsWithNotes). */
export const sharedWithNotes = (sharing: Sharing): Sharing =>
  typeof sharing === 'function' ? kit => sharing(kitWithNotes(kit)) : sharing;
