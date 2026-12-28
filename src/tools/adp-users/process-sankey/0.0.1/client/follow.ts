/* Where the elements of a diagram are once somebody else changed it: each is named by its place, and known again by its id,
   so that what is typed, moved or taken away is the element it was meant for. */
import { followIds } from '../../../../../core/client/portal/tool/kit';
import type { SankeyDocument } from '../document';
import { elementsOf, idOfElement } from '../format/arranging/thickness-and-findings';

export const followElements = followIds<SankeyDocument>(doc =>
  elementsOf(doc).map(element => [element, idOfElement(doc, element)] as const),
);
