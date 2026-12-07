/* What a new graph query starts with: a query that shows what is related to what in the knowledge graph it is in. */
import type { GraphQueryDocument } from '../../../../../client/tools/adp/data-graph-query/tools-document';

export const starter = (): GraphQueryDocument => ({
  text: '// what is related to what\nMATCH (a)-[]->(b)\nRETURN a.type AS type, a.name AS name, count(b) AS relations\nORDER BY relations DESC\nLIMIT 10',
});
