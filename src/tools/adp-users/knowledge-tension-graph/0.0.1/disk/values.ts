/* What a tension graph may hold: the bounds of its numbers, the certainties it knows, and what an id is. */
import type { TensionCertainty } from '../document';

/* where a value can be set, and what a wish can be about */
export const LEAST = 0;
export const MOST = 100;
/* the most room a wish gives: half of the scale to each side is all of it */
export const MOST_ROOM = 50;
export const STRENGTHS = { least: 1, most: 5 } as const;
export const CERTAINTIES = ['known', 'likely', 'guess'] as const satisfies readonly TensionCertainty[];
/* an id a part of the graph may have, short enough that a collaboration can name it */
export const ID = /^\S{1,60}$/;
