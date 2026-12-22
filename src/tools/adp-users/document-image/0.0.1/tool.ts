/* An image, as the catalogue has it: a picture file of the project (PNG, JPEG, BMP or GIF) shown as it is turned, cropped
   and adjusted here, with what a person or the agent drew on it. The picture file is never changed: the image is saved
   as another file. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'image-document',
  called: 'document-image',
  label: 'Image',
  icon: 'image',
  colour: 'green',
  stored: '.image.json',
  tool: 'image-document',
  word: 'Designer',
  files: true,
  everywhere: true,
  showsFiles: { endings: ['.png', '.jpg', '.jpeg', '.bmp', '.gif'], key: 'image' },
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set: after the PDF document */
export const at = 467;
/* the tools it depends on, each with the versions that fit and whether it runs without it
   (src/core/platform/kind.ts, ToolNeed; test/tools/removable.mjs) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-image', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'write',
  about: 'Look at a picture, crop and adjust it, and draw on it.',
  keywords: ['picture', 'photo', 'PNG', 'JPEG', 'crop', 'annotate', 'drawing'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
