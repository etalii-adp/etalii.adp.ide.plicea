/* What a path dependency graph may hold: the bounds of its numbers, what can have happened at a door, and what an id
   is. */
import type { PathHappened } from '../document';

/* a pull, a distance and a strength */
export const LEAST = 0;
export const MOST = 100;
export const HAPPENED = [
  'taken',
  'opened',
  'ajar',
  'shut',
  'untried',
  'unknown',
] as const satisfies readonly PathHappened[];
/* what a way starts with: how strongly it draws, and how far it departs where it goes on and where it is another way
   beside one that is there already */
export const PULL = 50;
export const ONWARD = 10;
export const ELSEWHERE = 50;
/* what holds a path starts with */
export const STRENGTH = 30;
/* an id a part of the graph may have, short enough that a collaboration can name it */
export const ID = /^\S{1,60}$/;
/* the name of an icon of Plicea */
export const ICON = /^[\w-]{1,60}$/;
