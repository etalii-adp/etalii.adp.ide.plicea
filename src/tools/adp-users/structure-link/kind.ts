/* A link, as the catalogue has it: an element whose content comes from a folder of a repository, at a branch or a
   tag. What shows under it is read from there, so it takes nothing itself. */
import type { ToolKind, ToolNeed } from '../../kind';

export const kind = {
  name: 'link',
  called: 'structure-link',
  label: 'Link',
  icon: 'link',
  colour: 'muted',
  system: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 40;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = [{ tool: 'ide-hierarchy', min: '0.0.1', max: '1.0.0' }] as const satisfies readonly ToolNeed[];
