/* A link, as the catalogue has it: an element whose content comes from a folder of a repository, at a branch or a
   tag. What shows under it is read from there, so it takes nothing itself. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'link',
  called: 'structure-link',
  label: 'Link',
  icon: 'link',
  colour: 'muted',
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 40;
