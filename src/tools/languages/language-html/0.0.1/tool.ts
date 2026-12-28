/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. The HTML
   language is a language tool (etalii.adp spec 126, story 5): it has no kind, no document and no view. It serves
   HTML files, whichever tool opens them, with a language service that is part of Plicea: the language service of
   Visual Studio Code for HTML (vscode-html-languageservice), which knows the elements and the attributes of HTML,
   in the tool's own worker (worker/worker.ts), so it runs wherever Plicea does, the online version included, and is
   loaded when the first HTML file is shown. The sessions and what the editor shows are the IDE's part for languages
   (ide-language). */
import type { ToolDiscovery, ToolNamed, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* what its settings are kept under and its functions begin with, what Settings > Tools call it, and the files it
   serves */
export const named = {
  name: 'language-html',
  formerly: ['htmllang'],
  label: 'HTML language',
  serves: ['.html', '.htm'],
} as const satisfies ToolNamed;

/* the IDE's part for languages, which keeps its sessions and tells Problems what it finds */
export const needs = [
  { tool: 'ide-language', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-color-schemes', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'code',
  about:
    'Get the elements and attributes of HTML offered and described as you type, with tags that do not match found.',
  keywords: ['HTML', 'web page', 'language service', 'completion', 'elements', 'attributes', 'tags'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace): everywhere, since its language service is part of Plicea */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { named, needs, runsOn, discovery } satisfies ToolShared;
