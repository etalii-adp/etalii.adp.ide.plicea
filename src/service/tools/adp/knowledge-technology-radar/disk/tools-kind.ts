/* A technology radar, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'hypecycle',
  called: 'knowledge-technology-radar',
  label: 'Technology radar',
  icon: 'hypecycle',
  colour: 'orange',
  stored: '.radar.yaml',
  tool: 'hype',
  word: 'Diagram',
} as const satisfies ToolKind;
