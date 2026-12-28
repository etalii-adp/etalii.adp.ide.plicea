/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. The YAML
   language is a language tool (etalii.adp spec 126, story 5): it has no kind, no document and no view. It serves
   YAML files, whichever tool opens them, and holds each to the schema its first comment names (`# yaml-language-server: $schema=<name>`), where
   that schema is a file of the project or comes with Plicea; one on the internet is fetched only where a person
   switched that on. Its language service is part of Plicea: the data languages' worker (library-language-data), so
   it runs wherever Plicea does, the online version included. The sessions and what the editor shows are the IDE's part
   for languages (ide-language). */
import type { ToolDiscovery, ToolIo, ToolNamed, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* what its settings are kept under and its functions begin with, what Settings > Tools call it, and the files it
   serves */
export const named = {
  name: 'language-yaml',
  formerly: ['yamllang'],
  label: 'YAML language',
  serves: ['.yaml', '.yml'],
} as const satisfies ToolNamed;

/* the IDE's part for languages, which keeps its sessions and tells Problems what it finds, and the data languages,
   whose worker checks a text against a schema */
export const needs = [
  { tool: 'ide-language', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-language-data', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-color-schemes', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* the schema a file names at an address of the internet, fetched only where a person switched that on (FR-037) */
export const io = { anyHost: true } as const satisfies ToolIo;

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'code',
  about: 'Check YAML files as you type, against the schema a file names, with its keys offered and described.',
  keywords: ['YAML', 'schema', 'JSON Schema', 'language service', 'errors', 'completion', 'validation'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace): everywhere, since its language service is part of Plicea */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { named, needs, io, runsOn, discovery } satisfies ToolShared;
