/* A platform service, as the catalogue has it. A recipe of the New Project wizard brings it: no kind takes one
   unless a level says so. */
import type { ToolKind, ToolNeed } from '../../kind';

export const kind = {
  name: 'platformservice',
  called: 'platform-service',
  label: 'Platform service',
  icon: 'cloud',
  colour: 'red',
  stored: '.service.yaml',
  tool: 'form',
  word: 'Designer',
  areas: ['Platform'],
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 570;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = [
  { tool: 'ide-shell', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-hierarchy', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-symbols', min: '0.0.1', max: '1.0.0' },
] as const satisfies readonly ToolNeed[];
