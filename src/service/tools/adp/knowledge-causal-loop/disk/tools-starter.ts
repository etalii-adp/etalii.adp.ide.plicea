/* What a new causal loop diagram starts with: a small document that shows what the tool is for, which a person
   makes their own. Every variable and loop has an id of its own from the start, as every one a person adds gets one. */
import type { CausalLoopDocument } from '../../../../../client/tools/adp/knowledge-causal-loop/tools-document';

const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';
/* a new id of a variable or a loop: twelve letters and digits at random */
const newLoopsId = (): string =>
  [...crypto.getRandomValues(new Uint8Array(12))].map(byte => DIGITS[byte % DIGITS.length]).join('');

export const starter = (): CausalLoopDocument => ({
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
