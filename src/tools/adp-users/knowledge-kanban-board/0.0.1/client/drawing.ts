/* What every part of the drawing of a board takes, and what is drawn of a person an item is assigned to. */
import type { KanbanColor } from '../document';
import { COLORS } from '../disk/values';
import type { BoardGestures } from './handling/gestures';
import type { BoardShown, BoardState } from './use-board';

export interface Drawing {
  readonly shown: BoardShown;
  readonly state: BoardState;
  readonly gestures: BoardGestures;
}

/** The color of a part, as a style has it. */
export const cssOf = (color: KanbanColor | undefined): string => `var(--${color ?? 'muted'})`;
/** The first letters of the first and the last of somebody's names. */
export function initialsOf(name: string): string {
  const names = name.split(/\s+/).filter(Boolean);
  const [first = '', last = ''] = [names[0], names.length > 1 ? names[names.length - 1] : ''];
  return [first, last]
    .map(one => /^./u.exec(one)?.[0] ?? '')
    .join('')
    .toUpperCase();
}
/** The color somebody always has, by their name. */
export function colorOfPerson(name: string): string {
  let sum = 0;
  for (const letter of name.toLowerCase()) {
    sum = (sum * 31 + (letter.codePointAt(0) ?? 0)) % 9973;
  }
  return cssOf(COLORS[sum % (COLORS.length - 1)]);
}
