/* Selecting, typing in and removing a note, and showing an item as a note or as its card. */

import { onLevel, commit, show, noteOf, fileLocked, textOf, itemOf, changed, change } from './note-state';
import { $maybe } from '../../../dom';
import { clicks, lockOf, type NoteActions, FRESH, freePlace, noteFor, SHOWN } from './free-place';
import type { Typed } from '../../../tool/kit/writing/note-text';
import { putTyped, keyOnNote, typedIn, formatted } from '../../../tool/kit/writing/note';
import { openedProject, inTurn, refused } from '../../storage';
import { toast } from '../../../dialogs/popups';
import { settle } from '../../state';
import { present } from '../../../../../platform/present';
import { editSeveral } from '../../tools/tool-parts';
import { tick } from '../../../tool/kit/writing/markdown';
import type { Point, Item } from '../../types';
import { layoutOf } from '../card-places';
const fieldOf = (id: string): HTMLTextAreaElement | null => {
  const surface = onLevel.stage?.surface();
  return surface ? $maybe<HTMLTextAreaElement>(`.note[data-note="${id}"] textarea`, surface) : null;
};

/* selects a note, or none */
export function selectNote(id: string | null): void {
  if (onLevel.editing && onLevel.editing.id !== id) {
    commit();
  }
  onLevel.selected = id;
  /* a click after the selection went elsewhere is a first click again */
  if (!id) {
    clicks.forget();
  }
  show();
}

/* starts typing in a note: its text shows as Markdown, with the caret at its end */
export function edit(id: string): void {
  const note = noteOf(id);
  const level = onLevel.stage?.level;
  if (!note || !level || lockOf(level)) {
    return;
  }
  /* a file that is not written is not typed in: the note says so by its Edit button, which is off */
  if (fileLocked(note)) {
    return;
  }
  const text = textOf(note);
  /* the file of an item is typed in once it is here */
  if (text === undefined) {
    return;
  }
  if (onLevel.editing?.id !== id) {
    commit();
    onLevel.editing = { id, draft: text, from: text };
  }
  onLevel.selected = id;
  show();
  const field = fieldOf(id);
  if (!field) {
    return;
  }
  field.focus();
  field.setSelectionRange(field.value.length, field.value.length);
}

/* puts a text with its selection in the field, as what was typed there */
function put(id: string, field: HTMLTextAreaElement, to: Typed | null): void {
  if (!to || onLevel.editing?.id !== id) {
    return;
  }
  putTyped(field, to);
  onLevel.editing.draft = to.text;
}

/* deletes a note; Undo puts it back while that is still what was done last */
export function remove(id: string): void {
  const level = onLevel.stage?.level;
  if (!level || lockOf(level)) {
    return;
  }
  const item = itemOf(noteOf(id));
  if (item) {
    void showAsCard(item);
    return;
  }
  if (onLevel.editing?.id === id) {
    onLevel.editing = null;
  }
  openedProject()
    .levels.removeNote(level, id)
    .then(done => {
      changed();
      onLevel.stage?.surface()?.focus();
      toast(done.message, 'Undo', () => {
        inTurn(() => openedProject().history.undo(done.undo)).then(settle, refused);
      });
    }, refused);
}

/* what a note asks for */
export const noteActions: NoteActions = {
  edit,
  remove,
  colour: (id, colour) => {
    if (noteOf(id)?.colour !== colour) {
      void change(id, { colour });
    }
  },
  tick: (id, box, checked) => {
    const note = noteOf(id);
    const item = itemOf(note);
    const text = note && textOf(note);
    if (item && text !== undefined && !fileLocked(present(note, 'note'))) {
      void editSeveral(() => [{ item, doc: tick(text, box, checked), from: text }], `Edit ${item.name}`).then(changed);
      return;
    }
    if (note && !note.of) {
      void change(id, { text: tick(note.text, box, checked) });
    }
  },
  input: (id, text) => {
    if (onLevel.editing?.id === id) {
      onLevel.editing.draft = text;
    }
  },
  key: (id, event, field) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onLevel.stage?.surface()?.focus();
      return;
    }
    const to = keyOnNote(event, typedIn(field));
    if (to) {
      event.preventDefault();
      put(id, field, to);
    }
  },
  format: (id, what, field) => {
    put(id, field, formatted(what, typedIn(field)));
  },
  done: id => {
    if (onLevel.editing?.id === id) {
      commit();
    }
  },
};

/* starts typing in a note that was just added, once the level that shows holds it: the answer to adding it can come
   before the level is read again with it, as it does where reading the level takes a while */
function editWhenShown(id: string, until = performance.now() + 3000): void {
  if (noteOf(id)) {
    edit(id);
  } else if (performance.now() < until && onLevel.selected === id) {
    requestAnimationFrame(() => {
      editWhenShown(id, until);
    });
  }
}

/* Puts a new note on the canvas that shows and starts typing in it: with its middle at a point of the page, or without
   one at a free place of what shows of the canvas. */
export async function addNote(at?: Point): Promise<void> {
  const on = onLevel.stage;
  const surface = on?.surface();
  if (!on || !surface) {
    return;
  }
  const rect = surface.getBoundingClientRect();
  const view = on.view();
  const point = at
    ? {
        x: (at.x - rect.left - view.x) / view.k - FRESH.width / 2,
        y: (at.y - rect.top - view.y) / view.k - FRESH.height / 2,
      }
    : freePlace(on, surface);
  try {
    const made = await openedProject().levels.addNote(on.level, {
      x: Math.round(point.x),
      y: Math.round(point.y),
      ...FRESH,
    });
    if (onLevel.stage?.level.id !== on.level.id) {
      return;
    }
    onLevel.selected = made.note.id;
    changed();
    editWhenShown(made.note.id);
  } catch (error) {
    refused(error);
  }
}

/* Shows an item of a level as a note in the place of its card, where its card is; the note is selected where the
   canvas of the level shows. */
export async function showAsNote(item: Item): Promise<void> {
  const level = item.parent;
  if (!level || noteFor(level, item)) {
    return;
  }
  const at = layoutOf(level)[(level.children ?? []).indexOf(item)] ?? { x: 0, y: 0 };
  try {
    const made = await openedProject().levels.addNote(
      level,
      { x: Math.round(at.x), y: Math.round(at.y), ...SHOWN },
      '',
      '',
      '',
      item.id,
    );
    if (onLevel.stage?.level.id !== level.id) {
      return;
    }
    onLevel.selected = made.note.id;
    changed();
  } catch (error) {
    refused(error);
  }
}

/* Shows an item that shows as a note as its card again, where the note was. */
export async function showAsCard(item: Item): Promise<void> {
  const level = item.parent;
  const note = level && noteFor(level, item);
  if (!level || !note) {
    return;
  }
  if (onLevel.editing?.id === note.id) {
    commit();
  }
  try {
    await openedProject().levels.removeNote(level, note.id);
    if (onLevel.selected === note.id) {
      onLevel.selected = null;
    }
    changed();
  } catch (error) {
    refused(error);
  }
}
