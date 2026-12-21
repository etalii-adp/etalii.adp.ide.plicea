/* What is wrong in a graph query's .gql: its text, which has to be a query of the language of graph queries, read as
   the query's tool reads it, by its Lark grammar (library-graph-query/query.ts), and how it shows what it finds. */
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import { checked, isObject, objectOf, oneOf, text } from '../../../../../../core/platform/service/checking';
import { loaded, parse } from '../../../../../libraries/library-graph-query/0.0.1/public';

export const checks: DocumentChecks = async ({ document }) => {
  const query = isObject(document) && typeof document.text === 'string' && document.text.trim() ? document.text : '';
  if (query) {
    await loaded();
  }
  return checked(document, objectOf({ text, shows: oneOf('table', 'graph') }, ['text']), (_, found) => {
    if (!query) {
      return;
    }
    try {
      parse(query);
    } catch (error) {
      found.push(`text is no query: ${error instanceof Error ? error.message : String(error)}`);
    }
  });
};
