/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared). The library of the dependencies is
   what the tools that show how a program is put together with dependency injection share, for C#, TypeScript, Python and
   Rust (Peter, 2026-12-24): the diagram with its levels, its switches and its legend, the compositions of a program and
   what goes wrong in them, the file it is kept in, what the agent is told, and the checks. The tool of a language says
   its words (language.ts) and brings the reader of its source, and nothing here knows one. It has no kind: it cannot be
   placed in the hierarchy. */
import type { ToolDiscovery, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the system tools of the IDE it reaches (src/core/loader/system.ts) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-properties', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-io', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what Settings > Tools call it */
export const label = 'Dependencies library';

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'parts',
  about: 'The diagram of how a program is put together that the dependencies tools of the languages share.',
  keywords: ['library', 'dependency injection', 'dependencies', 'diagram'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { needs, label, runsOn, discovery } satisfies ToolShared;
