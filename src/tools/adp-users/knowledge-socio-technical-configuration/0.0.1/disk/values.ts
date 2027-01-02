/* What a socio-technical configuration may hold: how an element can stand, the colors a topic can have, and what an id
   is. */
import type { ConfigState } from '../document';

export const STATES = ['present', 'needed', 'strained'] as const satisfies readonly ConfigState[];
/* the colors of Plicea a wheel is drawn in, in the order new topics take them */
export const COLORS = ['yellow', 'green', 'blue', 'red', 'orange', 'purple', 'teal', 'pink', 'cyan', 'lime'] as const;
export type ConfigColor = (typeof COLORS)[number];
/* an id a part of the configuration may have, short enough that a collaboration can name it */
export const ID = /^\S{1,60}$/;
/* the name of an icon of Plicea */
export const ICON = /^[\w-]{1,60}$/;
