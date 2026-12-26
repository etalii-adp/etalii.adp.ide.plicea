/* The steps of a diagram of steps as Link lists them (src/core/platform/service/items.ts), for the tools made of it: each by
   its id, or, where it has none yet, by its place (s.0 for the first); the arrows name steps by their places, never
   their ids. */
import type { ItemsForm } from '../../../../../core/platform/service/items';
import { JSON_FILE, namedLists } from '../../../../../core/platform/service/items';
import type { FlowDocument } from './document';

export const STEPS = { list: 'nodes', sort: 's', name: 'n', what: 'Step' } as const;

export const flowItems = (): ItemsForm<FlowDocument> =>
  namedLists<FlowDocument>([STEPS], {
    ...JSON_FILE,
    accepts: id => /^\S{1,64}$/.test(id),
  });
