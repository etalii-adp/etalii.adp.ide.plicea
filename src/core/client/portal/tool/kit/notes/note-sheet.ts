/* What the Properties show of a note of a diagram, and of several notes that are selected at once. */
import type { PropGroup, PropRow, PropSheet, PropSwatches } from '../../../../contract/types';
import { type Sheets, removes, typed } from '../../parts';
import { capital, inFull } from '../../../../../storage/text';
import { nonEmpty } from '../../../../../platform/present';
import {
  type KeptNote,
  NOTE_COLORS,
  type NoteChange,
  withNoteChanged,
  withoutNotes,
} from '../../../../../platform/notes/notes';
import type { NotesKept } from './held-notes';

type Notes = ReadonlyArray<Readonly<KeptNote>>;

/* what is typed as a number, where it is one */
const numberOf = (text: string): number | undefined => {
  const value = Number(text.trim());
  return text.trim() && Number.isFinite(value) ? value : undefined;
};

/* what changes some notes, and what takes them away */
const does = <T>(kept: NotesKept, ids: readonly string[], { change }: Sheets<T>) => ({
  say: (what: NoteChange): void =>
    void change(doc => {
      kept.set(
        doc,
        ids.reduce((notes, id) => withNoteChanged(notes, id, what), kept.of(doc)),
      );
    }),
  remove: (): void =>
    void change(doc => {
      kept.set(doc, withoutNotes(kept.of(doc), ids));
    }, ''),
});

/* the colors of a note, or of several, which may not have the same */
const colors = (notes: Notes, set: (colour: string) => void, lock: boolean): PropSwatches => {
  const swatch = notes[0]?.colour ?? '';
  return {
    swatch,
    swatches: NOTE_COLORS.map(name => [name, capital(name), `var(--${name})`] as const),
    set,
    lock,
    differs: notes.some(note => note.colour !== swatch),
  };
};

/** What the Properties show of a note; wide is how far one x is across the plane. */
export function noteSheet<T>(kept: NotesKept, note: Readonly<KeptNote>, sheets: Sheets<T>, wide: number): PropSheet {
  const { locked, item } = sheets;
  const { say, remove } = does(kept, [note.id], sheets);
  const added = note.addedAt ? new Date(note.addedAt) : undefined;
  const measure = (name: 'x' | 'y' | 'width' | 'height') =>
    typed(
      String(Math.round(note[name])),
      text => {
        const value = numberOf(text);
        if (value !== undefined) {
          say({ [name]: value });
        }
      },
      locked,
    );
  return {
    icon: 'note',
    colour: note.colour,
    title: 'Note',
    subtitle: `On ${item.name}`,
    groups: [
      [
        'Note',
        [
          ['Added by', nonEmpty(note.author) ?? 'Unknown'],
          ['Added', added && !Number.isNaN(added.getTime()) ? inFull(added) : 'Unknown'],
          [
            'Color',
            colors(
              [note],
              colour => {
                say({ colour });
              },
              locked,
            ),
          ],
        ],
      ],
      [
        'Text',
        [
          [
            'Text',
            typed(
              note.text,
              text => {
                say({ text });
              },
              locked,
              true,
            ),
          ],
          ['Written in', 'Markdown'],
        ],
      ],
      [
        'Layout',
        [
          /* where an x is no point of the plane but a time, a note is dragged to it */
          ...(wide === 1 ? ([['X', measure('x')]] as PropRow[]) : []),
          ['Y', measure('y')],
          ['Width', measure('width')],
          ['Height', measure('height')],
        ],
      ],
      removes('note', remove, locked),
    ],
  };
}

/** What the Properties show of several notes beside their removal: the color they have in common. */
export const notesInCommon = <T>(kept: NotesKept, notes: Notes, sheets: Sheets<T>): PropGroup => [
  'Notes',
  [
    [
      'Color',
      colors(
        notes,
        colour => {
          does(
            kept,
            notes.map(note => note.id),
            sheets,
          ).say({ colour });
        },
        sheets.locked,
      ),
    ],
  ],
];
