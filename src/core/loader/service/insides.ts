/* The forms of the kinds whose documents hold items of their own (src/core/platform/service/inside.ts), from every tool set, by
   the type of their kind. */
import { allShared, once } from '../set';
import type { InsideForm } from '../../platform/service/inside';
import { toolOf } from '../../platform/kind';
import { joined } from '../../platform/texts/joined';

const INSIDE = once((): Readonly<Record<string, InsideForm<unknown>>> => joined(allShared().map(set => set.insides)));

/* the form of a kind, by its type with or without a version; none for a kind whose document holds no items */
export function insideFormOf(type: string | undefined): InsideForm<unknown> | undefined {
  const bare = toolOf(type ?? '');
  return Object.hasOwn(INSIDE(), bare) ? INSIDE()[bare] : undefined;
}
