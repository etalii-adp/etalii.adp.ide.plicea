/* A Python project, as the catalogue has it. */
import type { ToolKind } from '../../../kind';

export const kind = {
  name: 'pyproject',
  called: 'application-project-python',
  label: 'Python project',
  icon: 'package',
  colour: 'blue',
  takes: ['python', 'group'],
  holdsFiles: true,
  holdsGroups: true,
  areas: ['Applications'],
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 290;
