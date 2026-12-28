/* What a graph view offers the agent a person set (src/core/platform/service/agent.ts): its query, its layout and which
   nodes were moved, and the functions that change each, as a person does on the view. A text that is no query is
   refused before it is written. Nothing here reads a disk: the graph is read beside the document. */
import type { AgentForm, AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  agentFunction as fn,
  copyOf,
  importEach,
  MOST_IMPORTED,
  namedIn,
  numberArg,
  refusedSaid,
  textArg,
  withMeta,
} from '../../../../../../core/platform/service/agent-kit';
import { graphBeside } from '../../../../data-knowledge-graph/0.0.1/public';
import {
  askedOf,
  loaded,
  nodesSaid,
  partOf,
  place,
  QUERY_ABOUT,
  type GraphLayout,
  type KnowledgeGraphDocument,
} from '../../../../../libraries/library-graph-query/0.0.1/public';
import { form } from '../../disk/disk';
import type { GraphViewDocument } from '../../document';
import { meta } from './meta';
import { nth } from '../../../../../../core/platform/present';

type Doc = GraphViewDocument;

const LAYOUTS: readonly GraphLayout[] = ['layers', 'rings', 'web'];
/* how near the edge of the plane a node may be, as where it is dragged */
const EDGE = 16;

/* a function that reads the knowledge graph the view is in */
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
      'Writes the query that says which nodes the view shows, and answers which those are; nodes that were moved go back to where the layout puts them.',
      {
        query: {
          type: 'string',
          description: 'The whole query. A view needs no RETURN: it shows every node it finds.',
        },
      },
      ['query'],
      (before, args, context) => {
        const graph = context?.prepared as KnowledgeGraphDocument;
        const query = textArg(args, 'query');
        const found = askedOf(graph, query);
        return {
          document: { ...before, query, places: {} },
          said: `Wrote the query. ${nodesSaid(graph, found)}`,
          label: 'Write query',
        };
      },
    ),
  ),
  fn(
    'set_layout',
    'Lays the nodes out anew: in layers, in rings or as a web; nodes that were moved go back to where the layout puts them.',
    { layout: { type: 'string', enum: LAYOUTS, description: 'How the nodes are laid out.' } },
    ['layout'],
    (before, args) => {
      const layout = textArg(args, 'layout') as GraphLayout;
      return { document: { ...before, layout, places: {} }, said: `Laid out as ${layout}.`, label: 'Lay out' };
    },
  ),
  reading(
    fn('list_nodes', 'Lists the nodes the view shows, with where each is drawn.', {}, [], (before, _args, context) => {
      const graph = context?.prepared as KnowledgeGraphDocument;
      if (!before.query.trim()) {
        return { said: 'The view asks nothing yet: write its query with set_query.' };
      }
      const found = askedOf(graph, before.query);
      const part = partOf(graph, found.nodes);
      const { at } = place(
        part.nodes.map(node => node.id),
        part.edges.map(([from, , to]) => [from, to] as const),
        before.layout ?? 'layers',
        before.places,
      );
      return {
        said: [
          `Nodes (${part.nodes.length}):`,
          ...part.nodes.slice(0, MOST_IMPORTED).map(node => {
            const to = at.get(node.id);
            return `- ${node.type} "${node.name}" (id ${node.id})${to ? ` at ${to.x}, ${to.y}` : ''}`;
          }),
          part.nodes.length > MOST_IMPORTED ? `… and ${part.nodes.length - MOST_IMPORTED} more.` : '',
        ]
          .filter(Boolean)
          .join('\n'),
      };
    }),
  ),
  reading(
    fn(
      'move_nodes',
      'Puts nodes of the view where they are to be drawn, in the coordinates list_nodes answers.',
      {
        nodes: {
          type: 'array',
          minItems: 1,
          maxItems: MOST_IMPORTED,
          items: {
            type: 'object',
            properties: {
              node: { type: 'string', description: 'The node, by its name or its id.' },
              x: { type: 'number', description: 'How far from the left.' },
              y: { type: 'number', description: 'How far from the top.' },
            },
            required: ['node', 'x', 'y'],
          },
          description: 'The nodes, each with its place.',
        },
      },
      ['nodes'],
      (before, args, context) => {
        const graph = context?.prepared as KnowledgeGraphDocument;
        const doc = copyOf(before);
        const { nodes } = partOf(graph, askedOf(graph, before.query).nodes);
        const places = (doc.places ??= {});
        const { taken, refused } = importEach(args, 'nodes', given => {
          const at = namedIn(
            nodes,
            textArg(given, 'node'),
            'node',
            one => one.id,
            one => one.name,
          );
          places[nth(nodes, at).id] = {
            x: Math.max(EDGE, numberArg(given, 'x', true) ?? EDGE),
            y: Math.max(EDGE, numberArg(given, 'y', true) ?? EDGE),
          };
        });
        return {
          document: doc,
          said: [`Moved ${taken} node${taken === 1 ? '' : 's'}.`, refusedSaid(refused)].filter(Boolean).join(' '),
          label: taken === 1 ? 'Move node' : `Move ${taken} nodes`,
        };
      },
    ),
  ),
];

export const agent: AgentForm<Doc> = {
  name: 'graph_view',
  about: `A graph view draws the nodes that its query finds in the knowledge graph it is in, and the relations between them. The nodes themselves are changed in the knowledge graph. ${QUERY_ABOUT}`,
  read: source => {
    const doc = (source.trim() ? form.text.read(source) : {}) as Partial<Doc> | null;
    return { ...doc, query: doc?.query ?? '' };
  },
  write: form.text.write,
  describe: doc =>
    [
      `Laid out as ${doc.layout ?? 'layers'}; ${Object.keys(doc.places ?? {}).length} nodes were moved.`,
      '',
      'Query:',
      doc.query || '(none yet)',
    ].join('\n'),
  functions: withMeta(functions, meta),
};
