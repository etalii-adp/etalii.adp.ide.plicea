import type { VNode } from 'preact';
import { ADD_NOTE_ICON } from '../definition';
import type { NoteIconProps } from './note-icon';

/**
 * The icon at a box's top right (FR-015): the kind's icon for one open note, the icon for several with their count, and
 * with none, the way to add the first. It opens the box's list of notes; with nothing to show and nothing to add, it is
 * not there.
 */
export function NoteIcon({ mark, number, addLabel, canAdd, open, onToggle }: NoteIconProps): VNode | null {
  if (mark === null && !canAdd) {
    return null;
  }
  const label = mark === null ? `${addLabel} on ${number}` : mark.label;
  return (
    <button
      type="button"
      class={`mdi ${mark === null ? `${ADD_NOTE_ICON} hs-note-add` : `${mark.icon} hs-note-mark`}`}
      aria-label={label}
      aria-expanded={open}
      aria-haspopup="dialog"
      title={label}
      onClick={event => {
        event.stopPropagation();
        onToggle();
      }}
    >
      {mark !== null && mark.count > 1 && <span class="hs-note-count">{mark.count}</span>}
    </button>
  );
}
