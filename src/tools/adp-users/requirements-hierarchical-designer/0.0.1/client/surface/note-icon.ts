import type { NoteMark } from './note-mark';

export interface NoteIconProps {
  /** The mark of the open notes the box stands for, or null when it has none. */
  mark: NoteMark | null;
  /** The node's number, for a screen reader. */
  number: string;
  /** What the add control says: "New assessment". */
  addLabel: string;
  /** Whether a note can be added: false while the document cannot be changed. */
  canAdd: boolean;
  /** Whether the box's list is open. */
  open: boolean;
  onToggle: () => void;
}
