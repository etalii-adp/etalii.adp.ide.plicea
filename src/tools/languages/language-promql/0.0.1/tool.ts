/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. The PromQL
   language is a language tool (etalii.adp spec 126; Peter, 2026-12-26): it has no kind, no document and no view. It
   serves PromQL files, whichever tool opens them, with a language service that is part of Plicea:
   what Prometheus checks and completes PromQL with in its own pages (@prometheus-io/codemirror-promql). It runs in the
   tool's own worker (worker/worker.ts), so it is there wherever Plicea runs, the online version included, and is loaded
   when the first PromQL file is shown. */
import type { ToolDiscovery, ToolNamed, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* what its settings are kept under and its functions begin with, what Settings > Tools call it, and the files it
   serves */
export const named = {
  name: 'promqllang',
  label: 'PromQL language',
  serves: ['.promql'],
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
  about: 'Check PromQL queries of metrics as you type, with functions, aggregations and labels offered.',
  keywords: [
    'PromQL',
    'Prometheus',
    'Grafana',
    'metrics',
    'monitoring',
    'time series',
    'query',
    'language service',
    'completion',
  ],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace): everywhere, since its language service is part of Plicea */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { named, needs, runsOn, discovery } satisfies ToolShared;
