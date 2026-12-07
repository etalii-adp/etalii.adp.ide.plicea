/* A release pipeline, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'release',
  called: 'deployment-release',
  label: 'Release pipeline',
  icon: 'rocket',
  colour: 'red',
  stored: ['pipeline.did', 'stages.yaml'],
  tool: 'flow',
  word: 'Diagram',
} as const satisfies ToolKind;
