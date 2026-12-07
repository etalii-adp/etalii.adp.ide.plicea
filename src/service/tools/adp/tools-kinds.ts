/* Every tool of ADP as the catalogue has it, in the order of the catalogue: each from its own folder. The kinds from
   Web application on are what the recipes of the New Project wizard bring beside the others. */
import type { ToolKind } from '../../../client/tools/kind';
import { kind as agent } from './ai-agent/disk/tools-kind';
import { kind as evalset } from './ai-evaluation-set/disk/tools-kind';
import { kind as model } from './ai-model/disk/tools-kind';
import { kind as prompt } from './ai-prompt/disk/tools-kind';
import { kind as notebook } from './analysis-notebook/disk/tools-kind';
import { kind as code } from './analysis-query/disk/tools-kind';
import { kind as geomap } from './analysis-map/disk/tools-kind';
import { kind as dashboard } from './analysis-view/disk/tools-kind';
import { kind as csapp } from './application-console-csharp/disk/tools-kind';
import { kind as mobileapp } from './application-mobile/disk/tools-kind';
import { kind as srcproject } from './application-project/disk/tools-kind';
import { kind as pyproject } from './application-project-python/disk/tools-kind';
import { kind as service } from './application-service/disk/tools-kind';
import { kind as webapp } from './application-web/disk/tools-kind';
import { kind as tscomponent } from './component-tscript/disk/tools-kind';
import { kind as component } from './component-web/disk/tools-kind';
import { kind as entity } from './data-entity/disk/tools-kind';
import { kind as geodata } from './data-geojson/disk/tools-kind';
import { kind as graphquery } from './data-graph-query/disk/tools-kind';
import { kind as graphview } from './data-graph-view/disk/tools-kind';
import { kind as kgraph } from './data-knowledge-graph/disk/tools-kind';
import { kind as ontology } from './data-ontology/disk/tools-kind';
import { kind as pipeline } from './data-pipeline/disk/tools-kind';
import { kind as schema } from './data-schema/disk/tools-kind';
import { kind as source } from './data-source/disk/tools-kind';
import { kind as vocabulary } from './data-vocabulary/disk/tools-kind';
import { kind as environment } from './deployment-environment/disk/tools-kind';
import { kind as release } from './deployment-release/disk/tools-kind';
import { kind as doc } from './document-markdown/disk/tools-kind';
import { kind as htmldoc } from './document-html/disk/tools-kind';
import { kind as knowledgebase } from './knowledge-base/disk/tools-kind';
import { kind as causalloop } from './knowledge-causal-loop/disk/tools-kind';
import { kind as depgraph } from './knowledge-dependency-graph/disk/tools-kind';
import { kind as knowledgetable } from './knowledge-designer/disk/tools-kind';
import { kind as hypegraph } from './knowledge-hype-cycle-graph/disk/tools-kind';
import { kind as mindmap } from './knowledge-mind-map/disk/tools-kind';
import { kind as requirements } from './knowledge-requirements/disk/tools-kind';
import { kind as scribbles } from './knowledge-scribbles/disk/tools-kind';
import { kind as hypecycle } from './knowledge-technology-radar/disk/tools-kind';
import { kind as timeline } from './knowledge-timeline/disk/tools-kind';
import { kind as wardley } from './knowledge-wardley-map/disk/tools-kind';
import { kind as channel } from './platform-channel/disk/tools-kind';
import { kind as datastore } from './platform-data-store/disk/tools-kind';
import { kind as platformservice } from './platform-service/disk/tools-kind';
import { kind as procedure } from './quality-procedure/disk/tools-kind';
import { kind as testsuite } from './quality-test-suite/disk/tools-kind';
import { kind as csharp } from './source-csharp/disk/tools-kind';
import { kind as srcfile } from './source-file/disk/tools-kind';
import { kind as python } from './source-python/disk/tools-kind';
import { kind as typescript } from './source-tscript/disk/tools-kind';
import { kind as area } from './structure-area/disk/tools-kind';
import { kind as file } from './structure-file/disk/tools-kind';
import { kind as group } from './structure-group/disk/tools-kind';
import { kind as link } from './structure-link/disk/tools-kind';
import { kind as solution } from './structure-solution/disk/tools-kind';
import { kind as page } from './web-page/disk/tools-kind';
import { kind as theme } from './web-theme/disk/tools-kind';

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
  htmldoc,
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

/* the tools a team thinks with, in the order the New Project wizard offers them (each says what it offers in its
   tools-kind.ts, offer) */
export const OFFERED = [
  mindmap,
  timeline,
  depgraph,
  knowledgetable,
  knowledgebase,
  hypegraph,
  hypecycle,
  wardley,
  causalloop,
  requirements,
] as const;
