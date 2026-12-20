/* What a new technology radar starts with: a small document that shows what the tool is for, which a person makes
   their own. */
import type { HypeCycleDocument } from '../document';

export const newExampleFile = (): HypeCycleDocument => ({
  trends: [
    { name: 'Emerging idea', at: 8, plateau: 'over 10 years' },
    { name: 'Hyped technology', at: 24, plateau: '5 to 10 years' },
    { name: 'Disappointing technology', at: 47, plateau: '5 to 10 years' },
    { name: 'Maturing practice', at: 70, plateau: '2 to 5 years' },
    { name: 'Established practice', at: 92, plateau: 'under 2 years' },
  ],
});

/* What a new one starts with where the agent adds it, to fill it itself: no trend. */
export const newEmptyFile = (): HypeCycleDocument => ({ trends: [] });
