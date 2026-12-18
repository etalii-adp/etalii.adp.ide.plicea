/* What the template notes.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import type { DeepReadonly } from '../../../../core/client/common/tool/kit';
import type { MindNote } from '../document';

/* how an element of the map that is a note is named: n: and the note's id */
export const NOTE_MARK = 'n:';

export const noteMark = (id: string): string => NOTE_MARK + id;

export const noteMarked = (picked: string): string | null =>
  picked.startsWith(NOTE_MARK) ? picked.slice(NOTE_MARK.length) : null;

/* a note as the plane draws it: where, and how large */
export interface DrawnNote {
  note: DeepReadonly<MindNote>;
  x: number;
  y: number;
  width: number;
  height: number;
}
