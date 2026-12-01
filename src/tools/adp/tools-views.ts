/* The view of every tool of ADP: what the document area draws an item of a kind with, each from the folder of its tool.
   Every kind that opens in a tool, as its tools-kind.ts says, has one here: the type check holds that. */
import type { Tool } from '../../ide/tools/shared';
import type { KINDS } from './tools-kinds';
import { view as agent } from './ai-agent/tools-view';
import { view as evalset } from './ai-evaluation-set/tools-view';
import { view as model } from './ai-model/tools-view';
import { view as prompt } from './ai-prompt/tools-view';
import { view as notebook } from './analysis-notebook/tools-view';
import { view as code } from './analysis-query/tools-view';
import { view as geomap } from './analysis-map/tools-view';
import { view as dashboard } from './analysis-view/tools-view';
import { view as component } from './component-web/tools-view';
import { view as entity } from './data-entity/tools-view';
import { view as geodata } from './data-geojson/tools-view';
import { view as graphquery } from './data-graph-query/tools-view';
import { view as graphview } from './data-graph-view/tools-view';
import { view as kgraph } from './data-knowledge-graph/tools-view';
import { view as ontology } from './data-ontology/tools-view';
import { view as pipeline } from './data-pipeline/tools-view';
import { view as schema } from './data-schema/tools-view';
import { view as source } from './data-source/tools-view';
import { view as vocabulary } from './data-vocabulary/tools-view';
import { view as environment } from './deployment-environment/tools-view';
import { view as release } from './deployment-release/tools-view';
import { view as doc } from './document-markdown/tools-view';
import { view as knowledgebase } from './knowledge-base/tools-view';
import { view as causalloop } from './knowledge-causal-loop/tools-view';
import { view as depgraph } from './knowledge-dependency-graph/tools-view';
import { view as knowledgetable } from './knowledge-designer/tools-view';
import { view as hypegraph } from './knowledge-hype-cycle-graph/tools-view';
import { view as mindmap } from './knowledge-mind-map/tools-view';
import { view as requirements } from './knowledge-requirements/tools-view';
import { view as hypecycle } from './knowledge-technology-radar/tools-view';
import { view as timeline } from './knowledge-timeline/tools-view';
import { view as wardley } from './knowledge-wardley-map/tools-view';
import { view as channel } from './platform-channel/tools-view';
import { view as datastore } from './platform-data-store/tools-view';
import { view as platformservice } from './platform-service/tools-view';
import { view as procedure } from './quality-procedure/tools-view';
import { view as testsuite } from './quality-test-suite/tools-view';
import { view as csharp } from './source-csharp/tools-view';
import { view as srcfile } from './source-file/tools-view';
import { view as python } from './source-python/tools-view';
import { view as typescript } from './source-tscript/tools-view';
import { view as page } from './web-page/tools-view';
import { view as theme } from './web-theme/tools-view';

/* the kinds that open in a tool */
type Opening = Extract<(typeof KINDS)[number], { tool: string }>['name'];

const VIEWS: Record<Opening, Tool> = {
  source,
  pipeline,
  schema,
  entity,
  ontology,
  vocabulary,
  kgraph,
  graphview,
  graphquery,
  geodata,
  geomap,
  model,
  prompt,
  agent,
  evalset,
  dashboard,
  notebook,
  page,
  theme,
  component,
  typescript,
  csharp,
  python,
  release,
  environment,
  testsuite,
  procedure,
  mindmap,
  timeline,
  depgraph,
  knowledgebase,
  knowledgetable,
  hypecycle,
  hypegraph,
  wardley,
  causalloop,
  requirements,
  doc,
  code,
  srcfile,
  datastore,
  channel,
  platformservice,
};

/* the view of a kind; a kind that opens in no tool has none */
export const viewOf = (kind: string): Tool | undefined => (VIEWS as Record<string, Tool | undefined>)[kind];
