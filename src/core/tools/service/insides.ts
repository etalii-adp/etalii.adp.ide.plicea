/* The forms of the kinds whose documents hold items of their own (src/core/tools/service/inside.ts), from every tool set, by
   the type of their kind. */
import { allTools, merged } from '../set';
import type { InsideForm } from './inside';
import { toolOf } from '../kind';

const INSIDE = (): Readonly<Record<string, InsideForm<unknown>>> => merged(...allTools()).insides;

/* the form of a kind, by its type with or without a version; none for a kind whose document holds no items */
export function insideFormOf(type: string | undefined): InsideForm<unknown> | undefined {
  const bare = toolOf(type ?? '');
  return Object.hasOwn(INSIDE(), bare) ? INSIDE()[bare] : undefined;
}
