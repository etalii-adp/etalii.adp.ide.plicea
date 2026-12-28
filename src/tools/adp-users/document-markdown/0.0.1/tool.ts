/* A Markdown document, as the catalogue has it: one .md file of Markdown, shown as rich text and changed there and in
   its text (etalii.adp spec 107). */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'document-markdown',
  formerly: ['doc'],
  label: 'Markdown document',
  icon: 'doc',
  colour: 'muted',
  stored: '.md',
  tool: 'document-markdown',
  word: 'Editor',
  files: true,
  text: true,
  everywhere: true,
  brief: true,
  notes: true,
  areas: ['Knowledge management', 'Documentation'],
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 460;
/* the system tools of the IDE it reaches (src/core/loader/system.ts) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'write',
  about: 'Write a document as rich text, kept as Markdown.',
  keywords: ['text', 'notes', 'documentation', 'readme', 'writing', 'report', 'chapters', 'book'],
  usual: true,
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
