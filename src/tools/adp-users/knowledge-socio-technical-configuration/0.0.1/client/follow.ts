/* Where the parts of a configuration are once somebody else changed it: each is named by its place, and known again by
   its id, so that what is typed, dragged or taken away is the part it was meant for. */
import { followIds } from '../../../../../core/client/portal/tool/kit';
import type { ConfigDocument } from '../document';
import { elementsOf, idOfElement } from '../format/parts';

export const followElements = followIds<ConfigDocument>(doc =>
  elementsOf(doc).map(element => [element, idOfElement(doc, element)] as const),
);
