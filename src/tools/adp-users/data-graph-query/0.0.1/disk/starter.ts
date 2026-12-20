/* What a new graph query starts with: a query that shows what is related to what in the knowledge graph it is in. */
import type { GraphQueryDocument } from '../document';

export const newExampleFile = (): GraphQueryDocument => ({
  text: '// what is related to what\nMATCH (a)-[]->(b)\nRETURN a.type AS type, a.name AS name, count(b) AS relations\nORDER BY relations DESC\nLIMIT 10',
});

/* What a new one starts with where the agent adds it, to fill it itself: no query. */
export const newEmptyFile = (): GraphQueryDocument => ({ text: '' });
