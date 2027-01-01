/* What a new test suite starts with: what to go through first, none of which was run yet. */
import { emptyCheck, type CheckDocument } from '../../../../base/library-designers/0.0.1/disk/public';

export const newExampleFile = (): CheckDocument => ({
  ...emptyCheck(),
  rows: [
    ['It starts', 'Not run', ''],
    ['What a person enters is kept', 'Not run', ''],
    ['A wrong entry is refused and explained', 'Not run', ''],
  ],
});

/* and nothing yet where the agent adds it */
export const newEmptyFile = emptyCheck;
