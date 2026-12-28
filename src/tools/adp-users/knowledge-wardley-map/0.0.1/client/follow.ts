/* Where the components of a map are once somebody else changed it: each is named by its place, and known again by its id,
   or by its name where it has none, so that what is typed, moved or taken away is the component it was meant for. */
import { followWords } from '../../../../../core/client/portal/tool/kit';
import type { WardleyDocument } from '../document';

export const followElements = followWords<WardleyDocument>(doc =>
  doc.components.map(({ id, name }, at) => [String(at), id ?? name, !!id] as const),
);
