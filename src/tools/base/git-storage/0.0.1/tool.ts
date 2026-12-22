/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. Git storage
   answers the Git service of the storage contract, which the IDE's Git and Commit tool windows (ide-git, ide-commit) show (etalii.adp spec 113, C1). It has no
   kind: it cannot be placed in the hierarchy (FR-007, FR-009). */
import type { ToolDiscovery, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): the IDE's git, its hierarchy and its files
   (etalii.adp spec 116, part E) */
export const needs = [
  { tool: 'ide-git', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-io', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'together',
  about: 'Keep the history of your project in git, with its branches and remotes.',
  keywords: ['git', 'version control', 'commit', 'branches', 'history', 'GitHub'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { needs, runsOn, discovery } satisfies ToolShared;
