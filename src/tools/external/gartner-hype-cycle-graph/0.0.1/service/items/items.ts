/* The trends and triggers of a hype cycle graph as Link lists them (src/core/platform/service/items.ts): each by its id, or,
   where it has none yet, by its place (t.0 for the first trend, g.0 for the first trigger); what influences what is
   said by their places, never their ids. */
import { namedLists } from '../../../../../../core/platform/service/items';
import type { HypeGraphDocument } from '../../document';
import { form } from '../../disk/disk';

export const TRENDS = { list: 'trends', sort: 't', name: 'name', what: 'Trend' } as const;
export const TRIGGERS = { list: 'triggers', sort: 'g', name: 'name', what: 'Trigger' } as const;

export const items = namedLists<HypeGraphDocument>([TRENDS, TRIGGERS], {
  read: source => form.text.read(source) as HypeGraphDocument,
  write: form.text.write,
  accepts: id => /^\S{1,64}$/.test(id),
});
