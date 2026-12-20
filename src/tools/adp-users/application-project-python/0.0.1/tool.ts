/* A Python project, as the catalogue has it. */
import type { ToolKind, ToolShared } from '../../../../core/platform/kind';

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

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at } satisfies ToolShared;
