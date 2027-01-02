/* Where the parts of a diagram are once somebody else changed it: each is named by its place, and known again by its id,
   so that what is typed, dragged or taken away is the part it was meant for. */
import { followIds } from '../../../../../core/client/portal/tool/kit';
import type { PersonasDocument } from '../document';
import { elementsOf, idOfElement } from '../format/operations';

export const followElements = followIds<PersonasDocument>(doc =>
  elementsOf(doc).map(element => [element, idOfElement(doc, element)] as const),
);
