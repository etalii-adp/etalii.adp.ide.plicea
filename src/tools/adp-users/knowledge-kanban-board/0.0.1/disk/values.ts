/* What a Kanban board may hold: its colors, and what an id is. */
import type { KanbanColor } from '../document';

export const COLORS = [
  'blue',
  'green',
  'red',
  'yellow',
  'purple',
  'orange',
  'teal',
  'muted',
] as const satisfies readonly KanbanColor[];
export const isColor = (value: unknown): value is KanbanColor => COLORS.includes(value as KanbanColor);
/* an id a part of the board may have, short enough that a collaboration can name it */
export const ID = /^\S{1,60}$/;
/* the most items a column can be limited to */
export const MOST_LIMIT = 999;
