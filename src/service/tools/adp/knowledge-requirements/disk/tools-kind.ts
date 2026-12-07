/* A hierarchical requirements, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'requirements',
  called: 'knowledge-requirements',
  label: 'Hierarchical requirements',
  icon: 'reqtree',
  colour: 'blue',
  stored: '.requirements.md',
  tool: 'reqs',
  word: 'Designer',
} as const satisfies ToolKind;
