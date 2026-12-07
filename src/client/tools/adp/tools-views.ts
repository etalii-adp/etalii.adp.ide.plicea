import type { KINDS } from '../../../service/tools/adp/tools-kinds';
import * as agent from './ai-agent/tools-view';
import * as evalset from './ai-evaluation-set/tools-view';
import * as model from './ai-model/tools-view';
import * as prompt from './ai-prompt/tools-view';
import * as notebook from './analysis-notebook/tools-view';
import * as code from './analysis-query/tools-view';
import * as geomap from './analysis-map/tools-view';
import * as dashboard from './analysis-view/tools-view';
import * as component from './component-web/tools-view';
import * as entity from './data-entity/tools-view';
import * as geodata from './data-geojson/tools-view';
import * as graphquery from './data-graph-query/tools-view';
import * as graphview from './data-graph-view/tools-view';
import * as kgraph from './data-knowledge-graph/tools-view';
import * as ontology from './data-ontology/tools-view';
import * as pipeline from './data-pipeline/tools-view';
import * as schema from './data-schema/tools-view';
import * as source from './data-source/tools-view';
import * as vocabulary from './data-vocabulary/tools-view';
import * as environment from './deployment-environment/tools-view';
import * as release from './deployment-release/tools-view';
import * as doc from './document-markdown/tools-view';
import * as htmldoc from './document-html/tools-view';
import * as knowledgebase from './knowledge-base/tools-view';
import * as causalloop from './knowledge-causal-loop/tools-view';
import * as depgraph from './knowledge-dependency-graph/tools-view';
import * as knowledgetable from './knowledge-designer/tools-view';
import * as hypegraph from './knowledge-hype-cycle-graph/tools-view';
import * as mindmap from './knowledge-mind-map/tools-view';
import * as requirements from './knowledge-requirements/tools-view';
import * as scribbles from './knowledge-scribbles/tools-view';
import * as hypecycle from './knowledge-technology-radar/tools-view';
import * as timeline from './knowledge-timeline/tools-view';
import * as wardley from './knowledge-wardley-map/tools-view';
import * as channel from './platform-channel/tools-view';
import * as datastore from './platform-data-store/tools-view';
import * as platformservice from './platform-service/tools-view';
import * as procedure from './quality-procedure/tools-view';
import * as testsuite from './quality-test-suite/tools-view';
import * as csharp from './source-csharp/tools-view';
import * as srcfile from './source-file/tools-view';
import * as python from './source-python/tools-view';
import * as typescript from './source-tscript/tools-view';
import * as page from './web-page/tools-view';
import * as theme from './web-theme/tools-view';
import type { VNode } from 'preact';
import { type DocMode, type KeptView, type Tool } from '../../common/tool/kit';

/* the kinds that open in a tool */
type Opening = Extract<(typeof KINDS)[number], { tool: string }>['name'];

/* what the folder of a tool says of how it shows: its view, the ways it shows in, and where it keeps one of them */
interface Shows {
  view: Tool;
  shows: readonly Exclude<DocMode, 'editor'>[];
  /* of whatever document the tool has: the tool reads its own, and nobody else reads one through this */
  kept?: KeptView<any>;
  /* whether it shows its text itself, as something else than what is kept of it */
  ownText?: boolean;
  /* the file of its folder that is its text, where it is kept as more files than one and its text is one of them */
  textFile?: string;
  /* the small picture on the card of an item of it on a canvas, where the tool draws one of its own */
  thumb?: () => VNode;
}

const VIEWS: Record<Opening, Shows> = {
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
  scribbles,
  hypecycle,
  hypegraph,
  wardley,
  causalloop,
  requirements,
  doc,
  htmldoc,
  code,
  srcfile,
  datastore,
  channel,
  platformservice,
};

const of = (kind: string): Shows | undefined => (VIEWS as Record<string, Shows | undefined>)[kind];
/* the view of a kind; a kind that opens in no tool has none */
export const viewOf = (kind: string): Tool | undefined => of(kind)?.view;
/* the ways a kind shows in its tool, in the order of their buttons */
export const showsOf = (kind: string): Shows['shows'] => of(kind)?.shows ?? [];
/* where a kind keeps one of them in its document, if it does */
export const keptOf = (kind: string): Shows['kept'] => of(kind)?.kept;
/* whether the tool of a kind shows its text itself */
export const ownTextOf = (kind: string): boolean => !!of(kind)?.ownText;
/* the file of its folder that the text of a kind is, where its tool names one */
export const textFileOf = (kind: string): string | undefined => of(kind)?.textFile;
/* the small picture of a kind's tool on the card of an item on a canvas, where the tool draws one */
export const thumbOf = (kind: string): (() => VNode) | undefined => of(kind)?.thumb;
