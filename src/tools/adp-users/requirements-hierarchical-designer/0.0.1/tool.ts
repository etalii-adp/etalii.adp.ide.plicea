/* The Hierarchical requirement designer, as the catalogue has it: the designer etalii/hierarchical-requirement of the
   standalone IDE (etalii.adp definitions/designers/hierarchical-requirement.md), with the same page and the same
   files: one Markdown file of items and the requirements in them, and a registration beside it. It took the place of
   the tool knowledge-requirements, whose name it still reads. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'requirements-hierarchical-designer',
  formerly: ['requirements', 'knowledge-requirements'],
  label: 'Hierarchical requirement designer',
  icon: 'reqtree',
  colour: 'blue',
  stored: '.requirements.md',
  tool: 'requirements-hierarchical-designer',
  word: 'Designer',
  files: true,
  text: true,
  areas: ['Knowledge management'],
  offer: {
    id: 'requirements',
    option: 'Hierarchical requirement designer',
    about: 'Requirements in a hierarchy of items, with tags, categories and states',
    item: 'Requirements',
    itemAbout: 'The parts of a subject as items, and the requirements in them.',
  },
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 450;
/* where it stands among the tools a team thinks with, as the New Project wizard offers them */
export const offered = 10;
/* the system tools of the IDE it reaches (src/core/loader/system.ts) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-properties', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-links', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'specify',
  about: 'Write the requirements of a subject, ordered by its parts, on one page.',
  keywords: ['requirements', 'specification', 'acceptance criteria', 'user stories', 'scope', 'analysis', 'tracking'],
  usual: true,
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, offered, needs, runsOn, discovery } satisfies ToolShared;
