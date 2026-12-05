/* What a new item starts with, by its kind: each from the folder of its tool. A kind that is not named here starts with
   nothing, and its tool says so itself. */
import { starter as geomap } from './analysis-map/tools-starter';
import { starter as geodata } from './data-geojson/tools-starter';
import { starter as graphquery } from './data-graph-query/tools-starter';
import { starter as graphview } from './data-graph-view/tools-starter';
import { starter as kgraph } from './data-knowledge-graph/tools-starter';
import { starter as ontology } from './data-ontology/tools-starter';
import { starter as knowledgebase } from './knowledge-base/tools-starter';
import { starter as causalloop } from './knowledge-causal-loop/tools-starter';
import { starter as depgraph } from './knowledge-dependency-graph/tools-starter';
import { starter as knowledgetable } from './knowledge-designer/tools-starter';
import { starter as hypegraph } from './knowledge-hype-cycle-graph/tools-starter';
import { starter as mindmap } from './knowledge-mind-map/tools-starter';
import { starter as requirements } from './knowledge-requirements/tools-starter';
import { starter as scribbles } from './knowledge-scribbles/tools-starter';
import { starter as hypecycle } from './knowledge-technology-radar/tools-starter';
import { starter as timeline } from './knowledge-timeline/tools-starter';
import { starter as wardley } from './knowledge-wardley-map/tools-starter';
import { starter as page } from './web-page/tools-starter';

export const STARTERS: Record<string, (name: string) => unknown> = {
  ontology,
  kgraph,
  graphview,
  graphquery,
  geodata,
  geomap,
  mindmap,
  timeline,
  depgraph,
  knowledgebase,
  knowledgetable,
  scribbles,
  hypegraph,
  hypecycle,
  wardley,
  causalloop,
  requirements,
  page,
};
