/* A report of JasperReports (Peter, 2026-12-26): one .jrxml file, looked at as the pages it prints and changed there:
   its texts, tables, pictures and charts, with the data they show. What it knows of the format, in the form of version 6
   and of version 7, is in format/; the designer, the charts, the agent functions and the checks are the report library's
   (library-report). A change is a splice of the text of the file, so what it is not about stays as Jaspersoft Studio or
   another program wrote it. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'reporting-jrxml',
  formerly: ['jrxml-report'],
  label: 'JRXML report',
  icon: 'chart',
  colour: 'blue',
  stored: '.jrxml',
  tool: 'reporting-jrxml',
  word: 'Designer',
  files: true,
  text: true,
  adopts: true,
  everywhere: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 582;
/* the tools it depends on, each with the versions that fit and whether it runs without it
   (src/core/platform/kind.ts, ToolNeed; test/tools/removable.mjs) */
export const needs = [
  { tool: 'library-report', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-xml', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'data',
  about: 'Make a report of your data with charts and tables, kept as a JRXML file for JasperReports.',
  keywords: ['report', 'chart', 'dashboard', 'pie', 'table', 'JasperReports', 'Jaspersoft', 'figures'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
