/* A data pipeline, as the catalogue has it. */
import type { ToolKind } from '../../../kind';

export const kind = {
  name: 'pipeline',
  called: 'data-pipeline',
  label: 'Data pipeline',
  icon: 'flow',
  colour: 'green',
  stored: ['pipeline.did', 'mapping.yaml', 'transform.sql'],
  tool: 'flow',
  word: 'Diagram',
  shownFromText: true,
  holdsFiles: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 60;
