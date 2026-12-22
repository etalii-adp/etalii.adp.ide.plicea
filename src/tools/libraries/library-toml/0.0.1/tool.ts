/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. TOML is
   what the tools that keep their files as TOML read them with and change them by: a tree of what the file holds, each
   part with where it is written, and splices of the text, so that what a person or another program wrote around them
   stays as it was. The Rust tools (Cargo.toml) and the Python tools (pyproject.toml) read it. It knows no format of its
   own and has no kind: it cannot be placed in the hierarchy (etalii.adp spec 113, FR-007). The tools that use it depend
   on it as on any tool. */
import type { ToolDiscovery, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): none */
export const needs = [] as const satisfies readonly ToolNeed[];

/* what Settings > Tools call it */
export const label = 'TOML library';

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'parts',
  about: 'What reads and changes TOML files.',
  keywords: ['library', 'TOML'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { needs, label, runsOn, discovery } satisfies ToolShared;
