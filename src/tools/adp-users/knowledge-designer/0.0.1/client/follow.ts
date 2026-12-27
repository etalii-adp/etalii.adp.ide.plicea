/* Where the views of a table are once somebody else changed it: a view is named by its place and known again by its id;
   rows and properties are named by theirs. */
import { followIds } from '../../../../../core/client/common/tool/kit';
import type { KnowledgeTableDocument } from '../document';

export const followElements = followIds<KnowledgeTableDocument>(doc =>
  doc.views.map(({ id }, at) => [`v.${at}`, id] as const),
);
