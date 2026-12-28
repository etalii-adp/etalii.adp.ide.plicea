/* A website bookmark, as the catalogue has it: one .url file, an Internet Shortcut as Windows and the browsers write
   one, whose URL is the address of the website it shows. The address is entered in the Properties; the document shows
   the website, or why it cannot. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'content-bookmark-website',
  formerly: ['bookmark'],
  label: 'Website bookmark',
  icon: 'bookmark',
  colour: 'blue',
  stored: '.url',
  tool: 'content-bookmark-website',
  word: 'Designer',
  files: true,
  text: true,
  everywhere: true,
  adopts: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set: between the Markdown and the HTML document */
export const at = 465;
/* the tools it depends on, each with the versions that fit and whether it runs without it
   (src/core/platform/kind.ts, ToolNeed; test/tools/removable.mjs) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'write',
  about: 'Keep a website in your project, and read it beside your work.',
  keywords: ['link', 'URL', 'web page', 'reading', 'reference', 'research'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
