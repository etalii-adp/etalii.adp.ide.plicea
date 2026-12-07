/* What a new Gartner hype cycle graph starts with: a small document that shows what the tool is for, which a person
   makes their own. */
import { month } from '../../../../../client/tools/starting';
import type { HypeGraphDocument } from '../../../../../client/tools/adp/knowledge-hype-cycle-graph/tools-document';

export const starter = (): HypeGraphDocument => ({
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
