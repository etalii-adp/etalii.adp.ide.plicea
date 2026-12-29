/* What an SDG evaluation may hold: the directions and substances of a verdict, the bounds of a tension, the endings of a
   document it reads, and what an id is. */
import type { Direction, Substance } from '../document';

export const DIRECTIONS = ['for', 'against', 'named'] as const satisfies readonly Direction[];
export const SUBSTANCES = ['fully', 'partly'] as const satisfies readonly Substance[];
export const MOST_SCORE = 3;
/* an id a part of it may have, short enough that a collaboration can name it */
export const ID = /^\S{1,60}$/;
/* the endings of the documents that can be evaluated */
export const ENDINGS = ['.md', '.markdown', '.html', '.htm', '.pdf'] as const;
export const isReadable = (path: string): boolean => ENDINGS.some(ending => path.toLowerCase().endsWith(ending));
/* whose verdicts are the agent's, until a person makes them their own */
export const AGENT = 'Agent';
