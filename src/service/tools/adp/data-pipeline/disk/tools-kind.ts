/* A data pipeline, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'pipeline',
  called: 'data-pipeline',
  label: 'Data pipeline',
  icon: 'flow',
  colour: 'green',
  stored: ['pipeline.did', 'mapping.yaml', 'transform.sql'],
  tool: 'flow',
  word: 'Diagram',
} as const satisfies ToolKind;
