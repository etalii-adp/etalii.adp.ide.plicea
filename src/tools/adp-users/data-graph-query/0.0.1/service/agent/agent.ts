/* What a graph query offers the agent a person set (src/core/platform/service/agent.ts): its text, and the functions that
   write it and run it on the knowledge graph it is in, as a person does in its editor. A text that is no query is
   refused before it is written. Nothing here reads a disk: the graph is read beside the document. */
import type { AgentForm, AgentFunction } from '../../../../../../core/platform/service/agent';
import { agentFunction as fn, textArg, withMeta } from '../../../../../../core/platform/service/agent-kit';
import { graphBeside } from '../../../../data-knowledge-graph/0.0.1/disk/public';
import {
  askedOf,
  foundSaid,
  loaded,
  QUERY_ABOUT,
  type KnowledgeGraphDocument,
} from '../../../../../libraries/library-graph-query/0.0.1/public';
import type { GraphQueryDocument } from '../../document';
import { meta } from './meta';

type Doc = GraphQueryDocument;

/* a function that reads the knowledge graph the query is in */
const reading = (one: AgentFunction<Doc>): AgentFunction<Doc> => ({
  ...one,
  prepares: async (_doc, _args, files) => {
    await loaded();
    return graphBeside(files);
  },
});

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  reading(
    fn(
      'set_query',
      'Writes the query, and answers what it finds in the knowledge graph it is in.',
      {
        query: { type: 'string', description: 'The whole query; a line that starts with // is a remark.' },
        shows: {
          type: 'string',
          enum: ['table', 'graph'],
          description: 'Whether what it finds shows as a table or as a graph; as it is where none.',
        },
      },
      ['query'],
      (before, args, context) => {
        const query = textArg(args, 'query');
        const found = askedOf(context?.prepared as KnowledgeGraphDocument, query);
        const shows = args.shows === 'graph' || args.shows === 'table' ? args.shows : before.shows;
        return {
          document: { ...before, text: query, ...(shows ? { shows } : {}) },
          said: `Wrote the query. ${foundSaid(found)}`,
          label: 'Write query',
        };
      },
    ),
  ),
  reading(
    fn(
      'run_query',
      'Runs the query on the knowledge graph it is in and answers the rows it finds; or another query, which is not written.',
      { query: { type: 'string', description: 'A query to run in place of the one it has, to try it.' } },
      [],
      (before, args, context) => {
        const query = textArg(args, 'query', true) || before.text;
        if (!query.trim()) {
          throw new Error('The query asks nothing yet: write it with set_query.');
        }
        return { said: foundSaid(askedOf(context?.prepared as KnowledgeGraphDocument, query)) };
      },
    ),
  ),
];

/* a query is kept with how it shows, as JSON; a file that is the text of a query alone is read, and stays one */
const isJson = (source: string): boolean => source.trimStart().startsWith('{');

export const agent: AgentForm<Doc> = {
  name: 'graph_query',
  about: `A graph query asks the knowledge graph it is in, and shows what it finds as a table or as a graph. ${QUERY_ABOUT}`,
  read: source => {
    if (!isJson(source)) {
      return { text: source };
    }
    const doc = JSON.parse(source) as Partial<Doc>;
    return { ...doc, text: doc.text ?? '' };
  },
  write: (doc, was = '') => (was.trim() && !isJson(was) && !doc.shows ? doc.text : JSON.stringify(doc, null, 2) + '\n'),
  describe: doc => `Shows what it finds as a ${doc.shows ?? 'table'}.\n\nQuery:\n${doc.text || '(none yet)'}`,
  functions: withMeta(functions, meta),
};
