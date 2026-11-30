/* What a new item starts with, by its kind: the small document its tool has for it (tools-starter.ts in the folder of
   the tool). A kind without one starts with nothing, and its tool says so itself. */
import { STARTERS } from '../../../../tools/adp/tools-starters';

/* the text a new item of a kind starts with, when its tool has one */
export const starterOf = (kind: string, name: string): string | undefined =>
  Object.hasOwn(STARTERS, kind) ? JSON.stringify(STARTERS[kind](name)) : undefined;
