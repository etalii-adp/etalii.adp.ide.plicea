/* What a values compass may hold: the answers and scales it knows, the bounds of its number, and what an id is. */
import type { CompassScale, CompassValue, CompassVerdict } from '../document';

export const VERDICTS = ['much', 'more', 'equal', 'skipped'] as const satisfies readonly CompassVerdict[];
export const SCALES = ['choice', 'degrees'] as const satisfies readonly CompassScale[];
/* how many of the most valued can be thought through as virtues, and how many are where nobody says */
export const REFLECT = { least: 1, most: 20, usual: 5 } as const;
/* the texts of a value beside its name, in the order they are written */
export const TEXTS = ['description', 'lacking', 'excess', 'situation', 'example'] as const satisfies ReadonlyArray<
  keyof CompassValue
>;
export type CompassText = (typeof TEXTS)[number];
/* an id a part of the compass may have, short enough that a collaboration can name it */
export const ID = /^\S{1,60}$/;
