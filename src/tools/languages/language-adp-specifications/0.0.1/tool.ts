/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. The ADP
   languages are a language tool (etalii.adp spec 126, story 7): it has no kind, no document and no view. It serves
   the files in which a tool engineer specifies a tool type and in which its tools are stored: a diagram's
   specification and definition (`.dis`, `.did`), a designer's (`.des`, `.ded`) and a format binding (`.fbl`), and
   holds each to the JSON Schema its language publishes, of which it carries a copy (schemas/). Its language service
   is part of Plicea: the data languages' worker (library-language-data), so it runs wherever Plicea does, the online
   version included; its own worker only hands over the schemas, so that they are loaded when the first such file is
   shown and not before. The sessions and what the editor shows are the IDE's part for languages (ide-language). */
import type { ToolDiscovery, ToolNamed, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* what its settings are kept under and its functions begin with, what Settings > Tools call it, and the files it
   serves */
export const named = {
  name: 'language-adp-specifications',
  formerly: ['adpspeclang'],
  label: 'ADP languages',
  serves: ['.dis', '.did', '.des', '.ded', '.fbl'],
} as const satisfies ToolNamed;

/* the IDE's part for languages, which keeps its sessions and tells Problems what it finds, and the data languages,
   whose worker checks a JSON text against a schema */
export const needs = [
  { tool: 'ide-language', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-language-data', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-color-schemes', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'code',
  about: 'Check the specifications and definitions of ADP tools as you type, with what each key is for.',
  keywords: ['DISL', 'DID', 'DESL', 'DED', 'FBL', 'tool engineer', 'schema', 'errors'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace): everywhere, since its language service is part of Plicea */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { named, needs, runsOn, discovery } satisfies ToolShared;
