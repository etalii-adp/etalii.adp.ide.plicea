/* The free notes of a diagram, the same in every tool whose documents have them: what a note is, its colors and sizes,
   and what adds, changes and takes one away. A document that is an object keeps them as its member notes, and one that is
   a text as lines of comment (notes-in-text.ts). A note's place is its top left corner, from where the diagram starts to
   count, so that a diagram that grows leaves its notes beside what they are about. How a page draws them is the tool
   kit's (src/core/client/portal/tool/kit/notes), and what the service says of them is in src/core/platform/service/notes.
   Nothing here draws or reads a disk. */
import { newShortGuid } from '../ids';

/** A note as a document keeps it; its text is Markdown. */
export interface KeptNote {
  id: string;
  text: string;
  colour: string;
  author?: string;
  addedAt?: string;
  x: number;
  y: number;
  width: number;
  height: number;
}
/** Whether a value has everything a note is drawn by; what else is wrong with it the Problems say (service/notes). */
export function isKeptNote(value: unknown): value is KeptNote {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const note = value as Partial<Record<keyof KeptNote, unknown>>;
  return (
    [note.id, note.text, note.colour].every(one => typeof one === 'string') &&
    [note.x, note.y, note.width, note.height].every(one => Number.isFinite(one))
  );
}
/** A document that keeps notes. */
export interface Noted {
  notes?: KeptNote[];
}
/** What of a note is changed. */
export type NoteChange = Partial<Pick<KeptNote, 'text' | 'colour' | 'x' | 'y' | 'width' | 'height'>>;
/** What a note is made with, beside its place. */
export type NoteMade = Partial<Pick<KeptNote, 'text' | 'colour' | 'author' | 'width' | 'height'>> & {
  readonly addedAt?: Date;
};
interface Place {
  readonly x: number;
  readonly y: number;
}
type Notes = ReadonlyArray<Readonly<KeptNote>>;

/** The colors a note can have, the first the one a new note gets. */
export const NOTE_COLORS = ['yellow', 'green', 'teal', 'blue', 'purple', 'red', 'orange'] as const;
/** How small and how large a note can be, and how large a new one is. */
export const NOTE_SIZE = { least: { width: 120, height: 72 }, most: 1200, fresh: { width: 220, height: 150 } } as const;
/** How long the text of a note can be. */
export const NOTE_LONGEST = 20_000;
/* how far a new note stays from what is beside it */
const GAP = 24;

/** A note's size within what a note can have, in whole numbers. */
export const noteSized = (width: number, height: number): { width: number; height: number } => ({
  width: Math.round(Math.min(NOTE_SIZE.most, Math.max(NOTE_SIZE.least.width, width))),
  height: Math.round(Math.min(NOTE_SIZE.most, Math.max(NOTE_SIZE.least.height, height))),
});

/** The notes with one more, whose top left corner is at a place, and its id. */
export function withNoteAdded(notes: Notes, at: Place, made: NoteMade = {}): { notes: KeptNote[]; id: string } {
  const id = newShortGuid();
  const note: KeptNote = {
    id,
    text: made.text ?? '',
    colour: made.colour ?? NOTE_COLORS[0],
    x: Math.round(at.x),
    y: Math.round(at.y),
    ...noteSized(made.width ?? NOTE_SIZE.fresh.width, made.height ?? NOTE_SIZE.fresh.height),
    ...(made.author ? { author: made.author } : {}),
    addedAt: (made.addedAt ?? new Date()).toISOString(),
  };
  return { notes: [...notes, note], id };
}

/* a note with what is given of it changed */
const changed = (note: Readonly<KeptNote>, what: NoteChange): KeptNote => ({
  ...note,
  ...(what.text !== undefined ? { text: what.text.replace(/\r\n?/g, '\n') } : {}),
  ...(what.colour !== undefined ? { colour: what.colour } : {}),
  ...(what.x !== undefined ? { x: Math.round(what.x) } : {}),
  ...(what.y !== undefined ? { y: Math.round(what.y) } : {}),
  ...(what.width !== undefined || what.height !== undefined
    ? noteSized(what.width ?? note.width, what.height ?? note.height)
    : {}),
});
/** The notes with what is given of one of them changed. */
export const withNoteChanged = (notes: Notes, id: string, what: NoteChange): KeptNote[] =>
  notes.map(note => (note.id === id ? changed(note, what) : note));

/** The notes without some of them. */
export const withoutNotes = (notes: Notes, ids: readonly string[]): KeptNote[] =>
  notes.filter(note => !ids.includes(note.id));

/** The first place at or right of one where a new note lies over no other. */
export function freePlace(
  notes: Notes,
  from: Place,
  size: { readonly width: number; readonly height: number } = NOTE_SIZE.fresh,
): { x: number; y: number } {
  const at = { x: from.x, y: from.y };
  const over = (): Readonly<KeptNote> | undefined =>
    notes.find(
      note =>
        at.x < note.x + note.width &&
        note.x < at.x + size.width &&
        at.y < note.y + note.height &&
        note.y < at.y + size.height,
    );
  for (let found = over(); found; found = over()) {
    at.x = found.x + found.width + GAP;
  }
  return at;
}
/** Where a new note goes where no place is said: over where the diagram starts, right of the notes that are there. */
export const placeOver = (
  notes: Notes,
  size: { readonly width: number; readonly height: number } = NOTE_SIZE.fresh,
): { x: number; y: number } => freePlace(notes, { x: 0, y: -size.height - GAP }, size);
/** How far up a new note goes to be over every note there is, where it is not known how far across they reach. */
export const overNotes = (notes: Notes, height: number): number =>
  Math.min(0, ...notes.map(note => note.y)) - height - GAP;

/** How the documents of a tool keep their notes: what they are, and the document with others, which may be the one that
    was given, changed. */
export interface NotesIn<D> {
  readonly of: (doc: D) => Notes;
  readonly with: (doc: D, notes: readonly KeptNote[]) => D;
}
/** The notes of a document that is an object: its member notes, which is not there where there are none. */
export const NOTES_MEMBER: NotesIn<object> = {
  of: doc => (doc as Noted).notes ?? [],
  with: (doc, notes) => {
    const noted: Noted = doc;
    if (notes.length) {
      noted.notes = [...notes];
    } else {
      delete noted.notes;
    }
    return doc;
  },
};

/* ---- what a canvas calls a note ---- */

/* what goes before the id of a note where a canvas names an element; no tool calls an element of its own this */
const MARK = 'note:';
/** What a canvas calls a note. */
export const noteMark = (id: string): string => MARK + id;
/** The id of the note a canvas calls something by; nothing where it is no note. */
export const noteMarked = (element: string): string | undefined =>
  element.startsWith(MARK) ? element.slice(MARK.length) : undefined;
