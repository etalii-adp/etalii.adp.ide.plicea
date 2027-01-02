/* Where the parts of a board are once somebody else changed it: each is known by its id. */
import { followIds } from '../../../../../core/client/portal/tool/kit';
import type { KanbanDocument } from '../document';
import { partsIn } from '../format/board';

export const followParts = followIds<KanbanDocument>(doc => partsIn(doc).map(({ id }) => [id, id] as const));
