/* A web application, as the catalogue has it. A recipe of the New Project wizard brings it: no kind takes one
   unless a level says so. */
import type { ToolKind, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'webapp',
  called: 'application-web',
  label: 'Web application',
  icon: 'window',
  colour: 'teal',
  takes: ['group', 'page', 'component', 'tscomponent', 'theme'],
  holdsFiles: true,
  holdsGroups: true,
  areas: ['Web'],
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 500;

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at } satisfies ToolShared;
