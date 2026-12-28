/* The notes of the canvas that shows: which is selected, typed in or moved, and what is changed of them. */

import { type Stage, lockOf } from './free-place';
import type { NoteBox, PropSheet, Note, Item, NoteChange } from '../../types';
import { byId, lockedWhy, unwritable, fromLink } from '../../model';
import { openedProject, refused } from '../../storage';
import { read } from '../../../tool/kit/writing/markdown';
import { inFull, capital } from '../../../../../storage/text';
import { state } from '../../state';
import { editSeveral } from '../../tools/tool-parts';
interface OnLevelState {
  stage: Stage | null;
  /* the selected note, by its id; the note that is typed in with its text as far as it was typed; the note that is being
   moved or resized, with where it is and how large while it is */
  selected: string | null;
  editing: { id: string; draft: string; from: string } | null;
  moving: { id: string; box: NoteBox } | null;
  /* what the Properties show of the selected note: while they show something else, no note is selected */
  sheet: PropSheet | null;
}

/* The canvas the notes are on, with what is done with them. */
export const onLevel: OnLevelState = {
  stage: null,
  selected: null,
  editing: null,
  moving: null,
  sheet: null,
};

export const noteOf = (id: string | null): Note | undefined =>
  id ? onLevel.stage?.level.notes?.find(note => note.id === id) : undefined;

/* the item a note shows in the place of its card, where it is one of an item that is still on the level */
export const itemOf = (note: Note | undefined, level: Item | undefined = onLevel.stage?.level): Item | undefined => {
  const item = note?.of ? byId(note.of) : undefined;
  return item && item.parent === level ? item : undefined;
};

/* the text of a note: its own, or the text of the file of the item it shows; undefined while that is on its way */
export const textOf = (note: Note): string | undefined => {
  if (!note.of) {
    return note.text;
  }
  const item = itemOf(note);
  return item ? openedProject().content.text(item) : '';
};

/* why a note of an item cannot be typed in, where its file is not written */
export const fileLocked = (note: Note): string | null => {
  const item = itemOf(note);
  return item ? (lockedWhy(item) ?? unwritable(item)) : null;
};

/* the sheet of a note, for the Properties */
export function sheetOf(note: Note, level: Item): PropSheet {
  const item = itemOf(note, level);
  const words = (item ? openedProject().content.text(item) : note.text) ?? '';
  const lines = read(words);
  const boxes = lines.filter(line => line.kind === 'check');
  const done = boxes.filter(box => box.checked).length;
  const from = lockOf(level);
  return {
    icon: 'note',
    colour: note.colour,
    title: item ? item.name : 'Note',
    subtitle: item ? `Shown as a note on ${level.name}` : 'On ' + level.name,
    groups: [
      [
        'Note',
        [
          [item ? 'Shown so by' : 'Added by', note.author],
          [item ? 'Shown so' : 'Added', inFull(note.addedAt)],
          ['Colour', capital(note.colour)],
          ['On canvas', level.name],
        ],
      ],
      [
        'Text',
        [
          ['Lines', String(words.trim() ? words.trim().split('\n').length : 0)],
          ['Checkboxes', boxes.length ? `${done} of ${boxes.length} ticked` : 'None'],
          ['Stored as', item ? 'Markdown, in its own file' : 'Markdown, in .adp'],
          ...(item ? ([['Colour and layout', 'In .adp']] as Array<[string, string]>) : []),
        ],
      ],
      [
        'Layout',
        [
          ['Position', `${Math.round(note.x)}, ${Math.round(note.y)}`],
          ['Size', `${Math.round(note.width)} × ${Math.round(note.height)}`],
        ],
      ],
      !!from?.link && ['Access', [['Read-only', `From ${fromLink(from)}`]]],
    ],
  };
}

/* Shows the selection as it is now: the Properties get the sheet of the selected note, or what they show without one,
   and the canvas is drawn again. The Properties are not brought up: the Toolbox may be what shows in their dock. */
export function show(): void {
  const note = noteOf(onLevel.selected);
  const level = onLevel.stage?.level;
  if (note && level) {
    state.inspected = onLevel.sheet = sheetOf(note, level);
  } else {
    if (onLevel.sheet && state.inspected === onLevel.sheet) {
      state.inspected = null;
    }
    onLevel.sheet = null;
    onLevel.selected = null;
  }
  onLevel.stage?.paint();
}

/* after a note changed: the level is modified, which the Explorer, the Commit tool window and the bars show as the
   stores they read tell them */
export function changed(): void {
  show();
}

export const change = (id: string, what: NoteChange): Promise<void> => {
  const level = onLevel.stage?.level;
  return level
    ? openedProject()
        .levels.changeNote(level, id, what)
        .then(changed, (error: unknown) => {
          refused(error);
          onLevel.stage?.paint();
        })
    : Promise.resolve();
};

/* hands over what was typed in a note, when it differs from what the note has */
export function commit(): void {
  const current = onLevel.editing;
  const note = noteOf(current?.id ?? null);
  if (!current) {
    return;
  }
  onLevel.editing = null;
  const item = itemOf(note);
  /* the text of a note of an item is its file, changed as the document's own tool changes it: one command, merged with
     what changed the file meanwhile, and shared where the document is */
  if (item) {
    if (current.from !== current.draft) {
      void editSeveral(() => [{ item, doc: current.draft, from: current.from }], `Edit ${item.name}`).then(changed);
    } else {
      onLevel.stage?.paint();
    }
    return;
  }
  if (note && note.text !== current.draft) {
    void change(current.id, { text: current.draft });
  } else {
    onLevel.stage?.paint();
  }
}
