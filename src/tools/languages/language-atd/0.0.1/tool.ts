/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. The ADP
   tool language is a language tool (etalii.adp spec 126, story 7): it has no kind, no document and no view. It serves
   `.atd` files, the tool descriptions of ATD in which a tool type of any kind is described completely (etalii.adp spec
   035), with the language service that specification makes: its WebAssembly build, which this tool's worker runs, so
   it is the same in the online version and in the program, and nothing is installed. The build is fetched when Plicea
   is built (server/fetch.mjs), from the release server/atd-lsp.lock names, and is loaded when the first `.atd` file is
   shown and by nobody who opens none (SC-006). The sessions and what the editor shows are the IDE's part for
   languages (ide-language). */
import type { ToolDiscovery, ToolNamed, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* what its settings are kept under and its functions begin with, what Settings > Tools call it, and the files it
   serves */
export const named = {
  name: 'language-atd',
  formerly: ['atdlang'],
  label: 'ADP tool language',
  serves: ['.atd'],
} as const satisfies ToolNamed;

/* the IDE's part for languages, which keeps its sessions and tells Problems what it finds */
export const needs = [
  { tool: 'ide-language', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-color-schemes', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'code',
  about: 'Check the tool descriptions of ADP as you type, with completion, definitions, usages and rename.',
  keywords: ['ATD', 'tool description', 'tool engineer', 'language service', 'errors', 'completion', 'rename'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace): everywhere, since its language service is part of Plicea */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { named, needs, runsOn, discovery } satisfies ToolShared;
