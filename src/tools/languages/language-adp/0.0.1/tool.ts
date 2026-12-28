/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. The ADP
   settings language is a language tool (etalii.adp spec 126, story 3): it has no kind, no document and no view. It
   serves the .adp files, in which Plicea keeps what an element is and how a folder shows, and holds each to the schema
   of the settings of the kind it names (each tool's settings-schema.json). Its language service is part of Plicea:
   the data languages' worker (library-language-data), so it runs wherever Plicea does, the online version included.
   The sessions and what the editor shows are the IDE's part for languages (ide-language). */
import type { ToolDiscovery, ToolNamed, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* what its settings are kept under and its functions begin with, what Settings > Tools call it, and the files it
   serves */
export const named = {
  name: 'language-adp',
  formerly: ['adplang'],
  label: 'ADP settings language',
  serves: ['.adp'],
} as const satisfies ToolNamed;

/* the IDE's part for languages, which keeps its sessions and tells Problems what it finds, and the data languages,
   whose worker checks a YAML text against a schema */
export const needs = [
  { tool: 'ide-language', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-language-data', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-color-schemes', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'code',
  about: 'Check .adp files as you type, with what each key is for and what a place may hold.',
  keywords: ['.adp', 'ADP', 'settings', 'YAML', 'schema', 'language service', 'errors', 'completion'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace): everywhere, since its language service is part of Plicea */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { named, needs, runsOn, discovery } satisfies ToolShared;
