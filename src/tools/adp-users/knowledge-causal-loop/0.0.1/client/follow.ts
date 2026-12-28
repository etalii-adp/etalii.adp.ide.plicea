/* Where the elements of a diagram are once somebody else changed it: each is named by its place, and known again by its id,
   so that what is typed, moved or taken away is the element it was meant for. */
import { type Followed, followIds } from '../../../../../core/client/portal/tool/kit';
import type { CausalLoopDocument } from '../document';
import { elementsOf, idOfElement, shownOf } from '../format/operations';

/* of the diagram as it is drawn, with what the selected scenario changes of it */
export const followShown = followIds<CausalLoopDocument>(doc =>
  elementsOf(doc).map(element => [element, idOfElement(doc, element)] as const),
);
/* of the diagram as its file holds it, whose elements are named as they are drawn */
export const followElements: Followed<CausalLoopDocument> = (from, to) => followShown(shownOf(from), shownOf(to));
