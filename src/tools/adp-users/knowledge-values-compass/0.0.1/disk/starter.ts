/* What a new values compass starts with: five values many people know, of which two comparisons are answered, so that
   the rest is asked at once. */
import type { CompassDocument } from '../document';
import { withShortGuids } from '../../../../../core/platform/ids';
import { REFLECT } from './values';

/* the names below stand for ids: each document made from it gets a ShortGuid for each (src/core/platform/ids.ts) */
export const newExampleFile = (): CompassDocument =>
  withShortGuids<CompassDocument>(
    {
      scale: 'choice',
      reflect: 3,
      values: [
        {
          id: 'honesty',
          name: 'Honesty',
          lacking: 'Keeping quiet about what others need to know',
          excess: 'Saying everything, whoever it hurts',
        },
        { id: 'freedom', name: 'Freedom' },
        { id: 'care', name: 'Care' },
        { id: 'courage', name: 'Courage' },
        { id: 'fairness', name: 'Fairness' },
      ],
      comparisons: [
        { id: 'c1', from: 'freedom', to: 'honesty', by: 'more' },
        { id: 'c2', from: 'courage', to: 'care', by: 'more' },
      ],
    },
    ['honesty', 'freedom', 'care', 'courage', 'fairness', 'c1', 'c2'],
  );

/* What a new one starts with where the agent adds it, to fill it itself: nothing. */
export const newEmptyFile = (): CompassDocument => ({
  scale: 'choice',
  reflect: REFLECT.usual,
  values: [],
  comparisons: [],
});
