/* An area, as the catalogue has it. */
import type { ToolKind, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'area',
  called: 'structure-area',
  label: 'Area',
  icon: 'folder',
  colour: 'muted',
  /* an area that is added takes whatever a solution is made of; the areas of a seed say themselves what they take */
  takes: [
    'group',
    'source',
    'pipeline',
    'schema',
    'ontology',
    'vocabulary',
    'kgraph',
    'geodata',
    'geomap',
    'model',
    'prompt',
    'agent',
    'evalset',
    'dashboard',
    'code',
    'jupyter-notebook',
    'page',
    'theme',
    'component',
    'tscomponent',
    'csapp',
    'pyproject',
    'release',
    'environment',
    'testsuite',
    'procedure',
    'mindmap',
    'timeline',
    'depgraph',
    'cascade',
    'orgchart',
    'sankey',
    'abm',
    'knowledgetable',
    'scribbles',
    'hypecycle',
    'hypegraph',
    'wardley',
    'causalloop',
    'requirements',
    'doc',
  ],
  system: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 20;

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. */
export const tool = { kind, at } satisfies ToolShared;
