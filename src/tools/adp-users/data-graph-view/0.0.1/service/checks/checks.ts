/* What is wrong in a graph view's .gview: its query, which has to be a query of the language of graph queries, read by
   its Lark grammar as the view reads it (library-graph-query/query.ts), how it lays the nodes out, and where nodes that
   were moved are. */
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import { checked, isObject, number, objectOf, oneOf, text } from '../../../../../../core/platform/service/checking';
import { loaded, parse } from '../../../../../libraries/library-graph-query/0.0.1/public';

const place = objectOf({ x: number, y: number }, ['x', 'y']);

export const checks: DocumentChecks = async ({ document }) => {
  const query = isObject(document) && typeof document.query === 'string' && document.query.trim() ? document.query : '';
  if (query) {
    await loaded();
  }
  return checked(
    document,
    objectOf({ query: text, layout: oneOf('layers', 'rings', 'web') }, ['query']),
    (doc, found) => {
      if (doc.places !== undefined) {
        if (!isObject(doc.places)) {
          found.push('places is not an object');
        } else {
          for (const [id, at] of Object.entries(doc.places)) {
            place(at, `places.${id}`, found);
          }
        }
      }
      if (!query) {
        return;
      }
      try {
        parse(query);
      } catch (error) {
        found.push(`query is no query: ${error instanceof Error ? error.message : String(error)}`);
      }
    },
  );
};
