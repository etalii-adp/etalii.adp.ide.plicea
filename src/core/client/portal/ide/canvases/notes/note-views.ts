/* The notes of a canvas as it draws them, and which of them is selected. */
import { type Stage, type NoteView, clicks, lockOf } from './free-place';
import { onLevel, commit, noteOf, itemOf, textOf, fileLocked } from './note-state';
import type { Item } from '../../types';
import { state } from '../../state';
import { read } from '../../../tool/kit/writing/markdown';
import { whenOf, inFull } from '../../../../../storage/text';

/* The canvas of a level shows from here on. On another level than before, nothing is selected or typed in. */
export function showNotes(on: Stage): void {
  if (onLevel.stage && onLevel.stage.level.id !== on.level.id) {
    leaveNotes(null);
  }
  onLevel.stage = on;
}

/* The document area shows something else from here on, or with next the canvas of that level: what was typed is handed
   over, and no note is selected. */
export function leaveNotes(next: Item | null): void {
  if (!onLevel.stage || onLevel.stage.level.id === next?.id) {
    return;
  }
  commit();
  if (onLevel.sheet && state.inspected === onLevel.sheet) {
    state.inspected = null;
  }
  onLevel.stage = null;
  onLevel.selected = null;
  onLevel.editing = null;
  onLevel.moving = null;
  onLevel.sheet = null;
}

/* true while a note is selected: the canvas marks no card then */
export const noteSelected = (): boolean =>
  !!onLevel.selected && state.inspected === onLevel.sheet && !!noteOf(onLevel.selected);

/* the notes of the canvas as it draws them now */
export function noteViews(): NoteView[] {
  const level = onLevel.stage?.level;
  if (!level) {
    return [];
  }
  /* the Properties went on to something else, or the note is gone */
  if (onLevel.selected && (state.inspected !== onLevel.sheet || !noteOf(onLevel.selected))) {
    onLevel.selected = null;
    onLevel.sheet = null;
    clicks.forget();
  }
  if (onLevel.editing && !noteOf(onLevel.editing.id)) {
    onLevel.editing = null;
  }
  const locked = !!lockOf(level);
  const now = new Date();
  const shown = new Set<string>();
  return (level.notes ?? []).flatMap(note => {
    const item = itemOf(note, level);
    /* a note of an item that left the level shows nothing, and a second note of one item neither */
    if (note.of && (!item || shown.has(item.id))) {
      return [];
    }
    if (item) {
      shown.add(item.id);
    }
    const typed = onLevel.editing?.id === note.id ? onLevel.editing.draft : null;
    const box =
      onLevel.moving?.id === note.id
        ? onLevel.moving.box
        : { x: note.x, y: note.y, width: note.width, height: note.height };
    const text = textOf(note);
    return [
      {
        note,
        box,
        selected: onLevel.selected === note.id,
        editing: typed !== null,
        draft: typed ?? '',
        text: text ?? '',
        coming: text === undefined,
        lines: read(text ?? ''),
        when: whenOf(note.addedAt, now),
        whenInFull: inFull(note.addedAt),
        locked,
        ...(item ? { item, place: (level.children ?? []).indexOf(item), fileLocked: !!fileLocked(note) } : {}),
      },
    ];
  });
}
