/* Where the entries of a calendar are once somebody else changed it: each is known by its id. */
import { followIds } from '../../../../../core/client/portal/tool/kit';
import type { CalendarDocument } from '../document';

export const followEntries = followIds<CalendarDocument>(doc => doc.entries.map(({ id }) => [id, id] as const));
