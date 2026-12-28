/* Where the elements and connections of a timeline are once somebody else changed it: each is named by its place, and
   known again by its id, so that what is typed, moved or taken away is the one it was meant for. */
import { followIds } from '../../../../../core/client/portal/tool/kit';
import type { TimelineDocument } from '../document';
import { connectionKey, elementKey, idOfKey } from '../format/operations';

export const followElements = followIds<TimelineDocument>(doc =>
  [...doc.elements.map((_, at) => elementKey(at)), ...(doc.connections ?? []).map((_, at) => connectionKey(at))].map(
    key => [key, idOfKey(doc, key)] as const,
  ),
);
