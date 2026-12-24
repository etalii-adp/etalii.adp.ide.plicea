/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. TypeScript is
   what a tool that holds TypeScript checks the types of its files with: the compiler and the declarations of the
   language, the browser and React, run beside the service (etalii.adp spec 124, contracts/library-typescript.md). It
   knows no tool that uses it and has no kind: it cannot be placed in the hierarchy (etalii.adp spec 113, FR-007). The
   tools that use it depend on it as on any tool, and take its public face from the version of it that runs
   (src/core/loader/loaded.ts, lendFaces). */
import type { ToolDiscovery, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): none */
export const needs = [] as const satisfies readonly ToolNeed[];

/* what Settings > Tools call it */
export const label = 'TypeScript library';

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'parts',
  about: 'What checks the types of TypeScript code, with the compiler of TypeScript itself.',
  keywords: ['library', 'TypeScript', 'type check', 'compiler', 'React'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { needs, label, runsOn, discovery } satisfies ToolShared;
