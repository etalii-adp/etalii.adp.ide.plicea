/* An area, as the catalogue has it. */
import type { ToolKind, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'structure-area',
  formerly: ['area'],
  label: 'Area',
  icon: 'folder',
  color: 'muted',
  /* an area that is added takes whatever a solution is made of; the areas of a seed say themselves what they take */
  takes: [
    'structure-group',
    'data-source',
    'data-pipeline',
    'data-schema',
    'data-ontology',
    'data-vocabulary',
    'data-knowledge-graph',
    'data-gis-geojson',
    'analysis-map',
    'ai-model',
    'ai-prompt',
    'ai-agent',
    'ai-evaluation-set',
    'reporting-rdl',
    'reporting-jrxml',
    'data-query-sql',
    'science-computation-jupyter-notebook',
    'web-page',
    'web-theme',
    'component-web',
    'component-typescript',
    'deployment-release',
    'deployment-environment',
    'quality-test-suite',
    'quality-procedure',
    'network-client-rest',
    'network-client-websockets',
    'network-client-grpc',
    'network-client-tcp',
    'network-client-udp',
    'network-snmp',
    'knowledge-mind-map',
    'knowledge-timeline',
    'knowledge-dependency-graph',
    'knowledge-cascading-dependency-graph',
    'knowledge-tension-graph',
    'knowledge-calendar',
    'knowledge-kanban-board',
    'knowledge-values-compass',
    'knowledge-path-dependence',
    'knowledge-socio-technical-configuration',
    'knowledge-target-audience-personas',
    'knowledge-sdg-evaluation',
    'knowledge-org-structure',
    'process-sankey',
    'ai-agent-behavior-modelling',
    'knowledge-designer',
    'knowledge-scribbles',
    'gartner-technology-radar',
    'gartner-hype-cycle-graph',
    'knowledge-wardley-map',
    'knowledge-causal-loop',
    'requirements-hierarchical-designer',
    'document-markdown',
  ],
  system: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 20;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. */
export const tool = { kind, at, runsOn } satisfies ToolShared;
