/* What a new graph view starts with: everything that is related in the knowledge graph it is in, as a web. */
import type { GraphViewDocument } from '../../../../../client/tools/adp/data-graph-view/tools-document';

export const starter = (): GraphViewDocument => ({ query: 'MATCH (a)-[]->(b)', layout: 'web' });
