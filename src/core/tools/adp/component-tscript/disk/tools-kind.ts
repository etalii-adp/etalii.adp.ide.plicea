/* A TypeScript component, as the catalogue has it. */
import type { ToolKind } from '../../../kind';

export const kind = {
  name: 'tscomponent',
  called: 'component-tscript',
  label: 'TypeScript component',
  icon: 'puzzle',
  colour: 'blue',
  takes: ['typescript', 'group'],
  holdsFiles: true,
  holdsGroups: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 250;
