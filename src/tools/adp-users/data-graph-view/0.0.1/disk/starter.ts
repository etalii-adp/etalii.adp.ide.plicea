/* What a new graph view starts with: everything that is related in the knowledge graph it is in, as a web. */
import type { GraphViewDocument } from '../document';

export const newExampleFile = (): GraphViewDocument => ({ query: 'MATCH (a)-[]->(b)', layout: 'web' });

/* what a new one starts with where the agent adds it: the same query either way: it holds no items of its own */
export const newEmptyFile = newExampleFile;
