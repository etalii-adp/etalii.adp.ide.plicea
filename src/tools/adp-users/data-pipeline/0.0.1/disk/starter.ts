/* What a new data pipeline starts with: three steps, one after the other, to rename and add to. */
import { emptyFlow, type FlowDocument } from '../../../../base/library-designers/0.0.1/disk/public';

export const newExampleFile = (): FlowDocument => ({
  nodes: [
    { n: 'Read', t: 'Source', x: 0, y: 0 },
    { n: 'Check', t: 'Validate', x: 1, y: 0 },
    { n: 'Keep', t: 'Sink', x: 2, y: 0 },
  ],
  edges: [
    [0, 1],
    [1, 2],
  ],
});

/* and nothing yet where the agent adds it */
export const newEmptyFile = emptyFlow;
