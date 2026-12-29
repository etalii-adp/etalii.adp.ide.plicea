/* An area, as the catalogue has it. */
import type { ToolKind, ToolPlace, ToolShared } from '../../../../core/platform/kind';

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
    'rdl-report',
    'jrxml-report',
    'code',
    'jupyter-notebook',
    'page',
    'theme',
    'component',
    'tscomponent',
    'release',
    'environment',
    'testsuite',
    'procedure',
    'netrest',
    'netws',
    'netgrpc',
    'nettcp',
    'netudp',
    'snmp',
    'mindmap',
    'timeline',
    'depgraph',
    'cascade',
    'tension',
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

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. */
export const tool = { kind, at, runsOn } satisfies ToolShared;
