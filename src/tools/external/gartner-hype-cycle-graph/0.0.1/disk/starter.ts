/* What a new Gartner hype cycle graph starts with: a small document that shows what the tool is for, which a person
   makes their own. */
import { month } from '../../../../../core/platform/starting';
import type { HypeGraphDocument } from '../document';

export const newExampleFile = (): HypeGraphDocument => ({
  trends: [
    { name: 'Established practice', start: month(-96), stop: month(-12), row: 0, phases: 4, tags: ['practice'] },
    { name: 'Maturing technology', start: month(-48), stop: month(36), row: 1, phases: 4, tags: ['technology'] },
    { name: 'Hyped technology', start: month(-18), stop: month(60), row: 2, phases: 3, tags: ['technology'] },
    { name: 'Emerging idea', start: month(-3), stop: month(72), row: 3, phases: 2, tags: ['idea'] },
  ],
  triggers: [{ name: 'A breakthrough', at: month(-24), row: 3 }],
  influences: [
    { trend: 0, to: 1 },
    { trend: 1, to: 2 },
    { trigger: 0, to: 2 },
    { trend: 2, to: 3 },
  ],
});

/* What a new one starts with where the agent adds it, to fill it itself: no trend, trigger or influence. */
export const newEmptyFile = (): HypeGraphDocument => ({ trends: [], triggers: [], influences: [] });
