/* Every tool of ADP as the catalogue has it, in the order of the catalogue: each from its own folder. The kinds from
   Web application on are what the recipes of the New Project wizard bring beside the others. */
import type { ToolKind } from '../kind';
import { kind as agent } from './ai-agent/tools-kind';
import { kind as evalset } from './ai-evaluation-set/tools-kind';
import { kind as model } from './ai-model/tools-kind';
import { kind as prompt } from './ai-prompt/tools-kind';
import { kind as notebook } from './analysis-notebook/tools-kind';
import { kind as code } from './analysis-query/tools-kind';
import { kind as geomap } from './analysis-map/tools-kind';
import { kind as dashboard } from './analysis-view/tools-kind';
import { kind as csapp } from './application-console-csharp/tools-kind';
import { kind as mobileapp } from './application-mobile/tools-kind';
import { kind as srcproject } from './application-project/tools-kind';
import { kind as pyproject } from './application-project-python/tools-kind';
import { kind as service } from './application-service/tools-kind';
import { kind as webapp } from './application-web/tools-kind';
import { kind as tscomponent } from './component-tscript/tools-kind';
import { kind as component } from './component-web/tools-kind';
import { kind as entity } from './data-entity/tools-kind';
import { kind as geodata } from './data-geojson/tools-kind';
import { kind as graphquery } from './data-graph-query/tools-kind';
import { kind as graphview } from './data-graph-view/tools-kind';
import { kind as kgraph } from './data-knowledge-graph/tools-kind';
import { kind as ontology } from './data-ontology/tools-kind';
import { kind as pipeline } from './data-pipeline/tools-kind';
import { kind as schema } from './data-schema/tools-kind';
import { kind as source } from './data-source/tools-kind';
import { kind as vocabulary } from './data-vocabulary/tools-kind';
import { kind as environment } from './deployment-environment/tools-kind';
import { kind as release } from './deployment-release/tools-kind';
import { kind as doc } from './document-markdown/tools-kind';
import { kind as knowledgebase } from './knowledge-base/tools-kind';
import { kind as causalloop } from './knowledge-causal-loop/tools-kind';
import { kind as depgraph } from './knowledge-dependency-graph/tools-kind';
import { kind as knowledgetable } from './knowledge-designer/tools-kind';
import { kind as hypegraph } from './knowledge-hype-cycle-graph/tools-kind';
import { kind as mindmap } from './knowledge-mind-map/tools-kind';
import { kind as requirements } from './knowledge-requirements/tools-kind';
import { kind as scribbles } from './knowledge-scribbles/tools-kind';
import { kind as hypecycle } from './knowledge-technology-radar/tools-kind';
import { kind as timeline } from './knowledge-timeline/tools-kind';
import { kind as wardley } from './knowledge-wardley-map/tools-kind';
import { kind as channel } from './platform-channel/tools-kind';
import { kind as datastore } from './platform-data-store/tools-kind';
import { kind as platformservice } from './platform-service/tools-kind';
import { kind as procedure } from './quality-procedure/tools-kind';
import { kind as testsuite } from './quality-test-suite/tools-kind';
import { kind as csharp } from './source-csharp/tools-kind';
import { kind as srcfile } from './source-file/tools-kind';
import { kind as python } from './source-python/tools-kind';
import { kind as typescript } from './source-tscript/tools-kind';
import { kind as area } from './structure-area/tools-kind';
import { kind as file } from './structure-file/tools-kind';
import { kind as group } from './structure-group/tools-kind';
import { kind as link } from './structure-link/tools-kind';
import { kind as solution } from './structure-solution/tools-kind';
import { kind as page } from './web-page/tools-kind';
import { kind as theme } from './web-theme/tools-kind';

export const KINDS = [
  solution,
  area,
  group,
  link,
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
  tscomponent,
  typescript,
  csapp,
  csharp,
  pyproject,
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
  scribbles,
  hypecycle,
  hypegraph,
  wardley,
  causalloop,
  requirements,
  doc,
  code,
  file,
  webapp,
  mobileapp,
  service,
  srcproject,
  srcfile,
  datastore,
  channel,
  platformservice,
] as const satisfies readonly ToolKind[];
