/* The trends of a technology radar as Link lists them (src/core/platform/service/items.ts): each by its id, or, where it has
   none yet, by its place (t.0 for the first). */
import { JSON_FILE, namedLists } from '../../../../../../core/platform/service/items';
import type { HypeCycleDocument } from '../../document';

export const TRENDS = { list: 'trends', sort: 't', name: 'name' } as const;

export const items = namedLists<HypeCycleDocument>([TRENDS], {
  ...JSON_FILE,
  accepts: id => /^\S{1,64}$/.test(id),
});
