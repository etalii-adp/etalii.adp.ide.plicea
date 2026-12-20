/* What a new causal loop diagram starts with: a small document that shows what the tool is for, which a person
   makes their own. Every variable and loop has an id of its own from the start, as every one a person adds gets one. */
import type { CausalLoopDocument } from '../document';
import { newShortGuid } from '../../../../../core/platform/ids';

/* a new id of a variable or a loop: a ShortGuid, as every id (src/core/platform/ids.ts) */
const newLoopsId = newShortGuid;

export const newExampleFile = (): CausalLoopDocument => ({
  variables: [
    { id: newLoopsId(), name: 'Demand', x: 230, y: 0 },
    { id: newLoopsId(), name: 'Revenue', x: 500, y: 110 },
    { id: newLoopsId(), name: 'Investment', x: 400, y: 300 },
    { id: newLoopsId(), name: 'Quality', x: 20, y: 300 },
    { id: newLoopsId(), name: 'Workload', x: 240, y: 150 },
  ],
  links: [
    { from: 0, to: 1, sign: '+' },
    { from: 1, to: 2, sign: '+' },
    { from: 2, to: 3, sign: '+', delay: true },
    { from: 3, to: 0, sign: '+' },
    { from: 0, to: 4, sign: '+' },
    { from: 4, to: 3, sign: '-' },
  ],
  loops: [
    { id: newLoopsId(), name: 'Growth', type: 'R', x: 400, y: 200 },
    { id: newLoopsId(), name: 'Limits to growth', type: 'B', x: 168, y: 182 },
  ],
});

/* What a new one starts with where the agent adds it, to fill it itself: no variable, link or loop. */
export const newEmptyFile = (): CausalLoopDocument => ({ variables: [], links: [], loops: [] });
