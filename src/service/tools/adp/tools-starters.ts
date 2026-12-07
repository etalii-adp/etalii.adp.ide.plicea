/* What a new item starts with, by its kind: each from the folder of its tool. A kind that is not named here starts with
   nothing, and its tool says so itself. */
import { starter as geomap } from './analysis-map/disk/tools-starter';
import { starter as geodata } from './data-geojson/disk/tools-starter';
import { starter as graphquery } from './data-graph-query/disk/tools-starter';
import { starter as graphview } from './data-graph-view/disk/tools-starter';
import { starter as kgraph } from './data-knowledge-graph/disk/tools-starter';
import { starter as ontology } from './data-ontology/disk/tools-starter';
import { starter as knowledgebase } from './knowledge-base/disk/tools-starter';
import { starter as causalloop } from './knowledge-causal-loop/disk/tools-starter';
import { starter as depgraph } from './knowledge-dependency-graph/disk/tools-starter';
import { starter as knowledgetable } from './knowledge-designer/disk/tools-starter';
import { starter as hypegraph } from './knowledge-hype-cycle-graph/disk/tools-starter';
import { starter as mindmap } from './knowledge-mind-map/disk/tools-starter';
import { starter as requirements } from './knowledge-requirements/disk/tools-starter';
import { starter as scribbles } from './knowledge-scribbles/disk/tools-starter';
import { starter as hypecycle } from './knowledge-technology-radar/disk/tools-starter';
import { starter as timeline } from './knowledge-timeline/disk/tools-starter';
import { starter as wardley } from './knowledge-wardley-map/disk/tools-starter';
import { starter as page } from './web-page/disk/tools-starter';
import { starter as doc } from './document-markdown/disk/tools-starter';
import { starter as htmldoc } from './document-html/disk/tools-starter';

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
  doc,
  htmldoc,
};
