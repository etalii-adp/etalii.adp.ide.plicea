/* A KQL query, as the catalogue has it (Peter, 2026-12-26): one file of text, opened in the code editor. What is wrong in
   it, what a place may hold and what is at a place come from the KQL language (language-kql), which serves its files. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'data-query-kql',
  formerly: ['kqlquery'],
  label: 'KQL query',
  icon: 'code',
  colour: 'blue',
  stored: '.kql',
  also: ['.csl'],
  tool: 'code',
  word: 'Editor',
  files: true,
  adopts: true,
  everywhere: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set: the languages of queries follow each other */
export const at = 135;
/* the system tools of the IDE it reaches (src/core/loader/system.ts) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-designers', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'data',
  about: 'Write a Kusto query of logs and telemetry, checked as you type.',
  keywords: [
    'KQL',
    'Kusto',
    'Azure Data Explorer',
    'Azure Monitor',
    'Log Analytics',
    'Microsoft Sentinel',
    'logs',
    'query',
  ],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
