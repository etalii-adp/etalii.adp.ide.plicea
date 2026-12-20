/* The components of a Wardley map as Link lists them (src/core/platform/service/items.ts): each by its id, or, where it has
   none yet, by its place (c.0 for the first); what needs what is said by the places of components, never their ids. */
import { JSON_FILE, namedLists } from '../../../../../../core/platform/service/items';
import type { WardleyDocument } from '../../document';

export const COMPONENTS = { list: 'components', sort: 'c', name: 'name' } as const;

export const items = namedLists<WardleyDocument>([COMPONENTS], {
  ...JSON_FILE,
  accepts: id => /^\S{1,64}$/.test(id),
});
