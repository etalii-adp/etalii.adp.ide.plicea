/* Where the trends and triggers of a graph are once somebody else changed it: each is named by its place, and known again
   by its id, or by its name where it has none, so that what is typed, moved or taken away is what it was meant for. */
import { followWords } from '../../../../../core/client/portal/tool/kit';
import type { HypeGraphDocument } from '../document';

export const followElements = followWords<HypeGraphDocument>(doc => [
  ...doc.trends.map(({ id, name }, at) => [`t.${at}`, `trend ${id ?? name}`, !!id] as const),
  ...doc.triggers.map(({ id, name }, at) => [`g.${at}`, `trigger ${id ?? name}`, !!id] as const),
]);
