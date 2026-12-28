/* An OWL ontology, as the catalogue has it: one .ttl file of Turtle that holds an ontology of OWL 2 (W3C OWL 2 Web
   Ontology Language, Mapping to RDF Graphs): its classes, object properties, data properties, annotation properties,
   individuals and datatypes, which its designer shows on tabs as Protégé does, each with what is said of it. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'data-ontology-owl',
  formerly: ['owl-ontology'],
  label: 'OWL ontology',
  icon: 'graph',
  colour: 'purple',
  stored: '.ttl',
  tool: 'data-ontology-owl',
  word: 'Designer',
  files: true,
  text: true,
  areas: ['Data'],
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set: after the ontology model */
export const at = 91;
/* the tools it depends on, each with the versions that fit and whether it runs without it
   (src/core/platform/kind.ts, ToolNeed; test/tools/removable.mjs) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-links', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'data',
  about: 'Design an OWL ontology: its classes, properties and individuals.',
  keywords: ['ontology', 'OWL', 'Turtle', 'RDF', 'Protégé', 'semantic web', 'classes', 'linked data'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
