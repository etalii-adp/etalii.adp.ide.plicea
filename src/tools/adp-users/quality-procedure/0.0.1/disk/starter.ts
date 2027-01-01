/* What a new validation procedure starts with: what to go through first, none of which was run yet. */
import { emptyCheck, type CheckDocument } from '../../../../base/library-designers/0.0.1/disk/public';

export const newExampleFile = (): CheckDocument => ({
  ...emptyCheck(),
  rows: [
    ['Every row has an id', 'Not run', ''],
    ['No row is there twice', 'Not run', ''],
    ['Every date lies in the past', 'Not run', ''],
  ],
});

/* and nothing yet where the agent adds it */
export const newEmptyFile = emptyCheck;
