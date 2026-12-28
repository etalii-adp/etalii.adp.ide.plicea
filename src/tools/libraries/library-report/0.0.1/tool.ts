/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. The report
   library is what the reporting tools share (Peter, 2026-12-26: "Add two new tools: reporting-rdl, reporting-jrxml"):
   a report as any format of one is read (model/report.ts), its data, its expressions, its charts and its pages, the
   designer they are all worked on in, and the agent functions, the checks and the links that are made of what a format
   says of itself (model/format.ts). It knows no format. It has no kind: it cannot be placed in the hierarchy. */
import type { ToolDiscovery, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed) */
export const needs = [
  { tool: 'library-xml' },
  { tool: 'ide-shell' },
  { tool: 'ide-hierarchy' },
  { tool: 'ide-problems' },
  { tool: 'ide-links' },
  { tool: 'ide-collaboration', optional: true },
] as const satisfies readonly ToolNeed[];

/* what Settings > Tools call it */
export const label = 'Report library';

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'parts',
  about: 'The designer, the charts and the data that the reporting tools share.',
  keywords: ['library', 'report', 'chart', 'table', 'pie'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { needs, label, runsOn, discovery } satisfies ToolShared;
