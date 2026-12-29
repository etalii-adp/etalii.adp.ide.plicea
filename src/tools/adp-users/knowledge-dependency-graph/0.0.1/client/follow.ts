/* Where the elements of a graph are once somebody else changed it: each is named by its place, and known again by its id,
   so that what is typed, moved or taken away is the element it was meant for. */
import { followIds } from '../../../../../core/client/portal/tool/kit';
import type { DependencyDocument } from '../document';
import { current, elementsOf, idOfElement } from '../format/operations';

export const followElements = followIds<DependencyDocument>(doc => {
  const shown = current(doc);
  return elementsOf(shown).map(element => [element, idOfElement(shown, element)] as const);
});
