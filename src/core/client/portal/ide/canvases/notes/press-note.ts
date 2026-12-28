/* What the notes on a level do: moving, sizing, editing and choosing them. */
import { LARGEST, SMALLEST, clicks, lockOf } from './free-place';
import type { NoteBox } from '../../types';
import { state } from '../../state';
import { clamp, hit } from '../../../dom';
import { pressed } from '../../../keys';
import { KEYS } from '../../../keys/default-keys';
import { follow, still } from '../../../drag';
import { onLevel, commit, noteOf, change, sheetOf } from './note-state';
import { noteSelected } from './note-views';
import { remove, edit, selectNote } from './note-actions';

/* What a key does on the canvas while a note is selected: Delete takes it away, Enter and F2 start typing in it, Escape
   selects nothing. False for a key that is not for a note. */
export function noteKey(event: KeyboardEvent): boolean {
  if (!noteSelected() || !onLevel.selected || onLevel.editing) {
    return false;
  }
  /* Delete takes a note of an item away no more than it takes the item away: the item shows as a card from its menu */
  if (pressed(event, KEYS.remove)) {
    if (noteOf(onLevel.selected)?.of) {
      return false;
    }
    remove(onLevel.selected);
  } else if (pressed(event, KEYS.open) || pressed(event, KEYS.rename)) {
    edit(onLevel.selected);
  } else if (event.key === 'Escape') {
    selectNote(null);
  } else {
    return false;
  }
  event.preventDefault();
  return true;
}

/* What the pointer does on a note: a click selects it, a second click within a moment starts typing in it, dragging
   moves it, and dragging its corner resizes it. The canvas holds the pointer meanwhile, as it does for a card. */
export function pressNote(event: PointerEvent, at: HTMLElement, surface: HTMLElement): void {
  const on = onLevel.stage;
  const id = at.dataset.note ?? '';
  const note = noteOf(id);
  if (!on || !note) {
    return;
  }
  const locked = !!lockOf(on.level);
  const resizes = !locked && !!hit(event, '[data-resize]');
  const from: NoteBox = { x: note.x, y: note.y, width: note.width, height: note.height };
  let moved = false;
  const move = (byX: number, byY: number): boolean => {
    if (onLevel.stage !== on) {
      return false;
    }
    if (locked || onLevel.editing?.id === id || (!moved && still(byX, byY))) {
      return true;
    }
    const scale = on.view().k;
    const dx = byX / scale;
    const dy = byY / scale;
    if (!moved) {
      moved = true;
      if (onLevel.editing) {
        commit();
      }
      onLevel.selected = id;
      state.inspected = onLevel.sheet = sheetOf(note, on.level);
    }
    onLevel.moving = {
      id,
      box: resizes
        ? {
            ...from,
            width: clamp(from.width + dx, SMALLEST.width, LARGEST),
            height: clamp(from.height + dy, SMALLEST.height, LARGEST),
          }
        : { ...from, x: Math.round(from.x + dx), y: Math.round(from.y + dy) },
    };
    on.paint();
    return true;
  };
  const up = (): void => {
    if (onLevel.stage !== on) {
      onLevel.moving = null;
      return;
    }
    const held = onLevel.moving;
    if (moved && held) {
      /* the note stays where it was let go until the storage has it there */
      void change(id, { box: held.box }).then(() => {
        if (onLevel.moving === held) {
          onLevel.moving = null;
          onLevel.stage?.paint();
        }
      });
      return;
    }
    if (clicks.second(id, !locked)) {
      edit(id);
    } else if (onLevel.editing?.id !== id) {
      selectNote(id);
    }
  };
  follow(event, surface, { move, up });
}
