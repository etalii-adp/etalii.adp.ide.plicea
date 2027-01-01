/* A platform service, as the catalogue has it. A recipe of the New Project wizard brings it: no kind takes one
   unless a level says so. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'platform-service',
  formerly: ['platformservice'],
  label: 'Platform service',
  icon: 'cloud',
  color: 'red',
  stored: '.service.yaml',
  tool: 'form',
  word: 'Designer',
  files: true,
  areas: ['Platform'],
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 570;
/* the system tools of the IDE it reaches (src/core/loader/system.ts) */
export const needs = [
  { tool: 'ide-shell' },
  { tool: 'ide-settings' },
  { tool: 'ide-hierarchy' },
  { tool: 'ide-symbols' },
  { tool: 'library-designers' },
  { tool: 'ide-agent', optional: true },
  { tool: 'ide-collaboration' },
  { tool: 'collaborate', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'run',
  about: 'Describe a service of the platform your solution runs on.',
  keywords: ['cloud', 'hosting', 'infrastructure', 'database', 'identity', 'Azure', 'AWS'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
