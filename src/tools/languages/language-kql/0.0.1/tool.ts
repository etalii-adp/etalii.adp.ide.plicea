/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. The KQL
   language is a language tool (etalii.adp spec 126; Peter, 2026-12-26): it has no kind, no document and no view. It
   serves KQL files, whichever tool opens them, with a language service that is part of Plicea:
   the language service of Azure Data Explorer (@kusto/language-service-next). It runs in the
   tool's own worker (worker/worker.ts), so it is there wherever Plicea runs, the online version included, and is loaded
   when the first KQL file is shown. */
import type { ToolDiscovery, ToolNamed, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* what its settings are kept under and its functions begin with, what Settings > Tools call it, and the files it
   serves */
export const named = {
  name: 'kqllang',
  label: 'KQL language',
  serves: ['.kql', '.csl'],
} as const satisfies ToolNamed;

/* the IDE's part for languages, which keeps its sessions and tells Problems what it finds, and what the languages of
   queries share */
export const needs = [
  { tool: 'ide-language', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-language-query', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'data',
  about: 'Check Kusto queries as you type, with operators, functions, tables and columns offered.',
  keywords: [
    'KQL',
    'Kusto',
    'Azure Data Explorer',
    'Azure Monitor',
    'Log Analytics',
    'Microsoft Sentinel',
    'logs',
    'query',
    'language service',
    'completion',
  ],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace): everywhere, since its language service is part of Plicea */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { named, needs, runsOn, discovery } satisfies ToolShared;
