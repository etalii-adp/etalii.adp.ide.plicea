/* A Python project, as the catalogue has it. */
import type { ToolKind } from '../../../../../tools/kind';

export const kind = {
  name: 'pyproject',
  called: 'application-project-python',
  label: 'Python project',
  icon: 'package',
  colour: 'blue',
  takes: ['python', 'group'],
} as const satisfies ToolKind;
