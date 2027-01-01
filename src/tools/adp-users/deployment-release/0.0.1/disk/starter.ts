/* What a new release pipeline starts with: four stages, one after the other, to rename and add to. */
import { emptyFlow, type FlowDocument } from '../../../../base/library-designers/0.0.1/disk/public';

export const newExampleFile = (): FlowDocument => ({
  nodes: [
    { n: 'Build', t: 'Stage', x: 0, y: 0 },
    { n: 'Test', t: 'Test', x: 1, y: 0 },
    { n: 'Approve', t: 'Gate', x: 2, y: 0 },
    { n: 'Release', t: 'Deploy', x: 3, y: 0 },
  ],
  edges: [
    [0, 1],
    [1, 2],
    [2, 3],
  ],
});

/* and nothing yet where the agent adds it */
export const newEmptyFile = emptyFlow;
