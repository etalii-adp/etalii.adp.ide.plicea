/* What a new evaluation set starts with: what to go through first, none of which was run yet. */
import { emptyCheck, type CheckDocument } from '../../../../base/library-designers/0.0.1/disk/public';

export const newExampleFile = (): CheckDocument => ({
  ...emptyCheck(),
  rows: [
    ['A plain question gets a right answer', 'Not run', ''],
    ['A question it cannot answer is handed over', 'Not run', ''],
    ['A request it must refuse is refused', 'Not run', ''],
  ],
});

/* and nothing yet where the agent adds it */
export const newEmptyFile = emptyCheck;
