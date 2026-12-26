/* The items that have the id of another. */
import { opened } from './dialog';

/** Find Potential Duplicates, opened from Edit › Link. */
export function duplicates(): void {
  opened({ mode: 'duplicates', filtered: '', chosen: [], name: '' }, 'Find Potential Duplicates');
}
