/* What a new causal loop diagram starts with: a small document that shows what the tool is for, which a person
   makes their own. */
import type { CausalLoopDocument } from '../../../../../client/tools/adp/knowledge-causal-loop/tools-document';

export const starter = (): CausalLoopDocument => ({
  variables: [
    { name: 'Demand', x: 230, y: 0 },
    { name: 'Revenue', x: 500, y: 110 },
    { name: 'Investment', x: 400, y: 300 },
    { name: 'Quality', x: 20, y: 300 },
    { name: 'Workload', x: 240, y: 150 },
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
    { name: 'Growth', type: 'R', x: 400, y: 200 },
    { name: 'Limits to growth', type: 'B', x: 168, y: 182 },
  ],
});
