/* What a knowledge graph offers the agent a person set (src/core/platform/service/agent.ts): its types, its relations and
   its nodes, a question asked of it in the language of graph queries, and the functions that add, change and take away
   node types, relation types, nodes and relations between nodes, as a person does them in its tables and in the
   Properties. A node is named by its id, or by its name where no other has it. Nothing here reads a disk. */
import type { AgentForm, AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  agentFunction as fn,
  copyOf,
  importEach,
  MOST_IMPORTED,
  namedIn,
  refusedSaid,
  textArg,
  textsArg,
  withMeta,
} from '../../../../../../core/platform/service/agent-kit';
import { newShortGuidBeside } from '../../../../../../core/platform/ids';
import { askedOf, foundSaid, loaded, QUERY_ABOUT } from '../../../../../libraries/library-graph-query/0.0.1/public';
import { COLOURS, removeNode, removeType, renameRelation, renameType } from '../../client/operations';
import { form } from '../../disk/disk';
import type { GraphNode, GraphValue, KnowledgeGraphDocument } from '../../document';
import { meta } from './meta';
import { drop } from '../../../../../../core/platform/drop';

type Doc = KnowledgeGraphDocument;
type Args = Readonly<Record<string, unknown>>;

/* the most nodes a reading of the graph lists; a query finds the others */
const MOST_NODES = 400;

const NODE = { type: 'string', description: 'The node, by its id, or by its name where no other has it.' } as const;
const TYPE = { type: 'string', description: 'The node type, by its name.' } as const;
const COLOUR = {
  type: 'string',
  enum: [...COLOURS, 'muted'],
  description: 'The colour its nodes are drawn in.',
} as const;
const PROPERTIES = {
  type: 'array',
  items: { type: 'string' },
  description: 'What a node of the type says of itself beside its name, as voltageLevel.',
} as const;
const LINK = {
  type: 'string',
  description: 'The id of the item that defines the type, as list_items gives it; "" for none.',
} as const;
const VALUES = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      property: { type: 'string', description: 'A property of its type.' },
      value: { type: 'string', description: 'What it says; a number is kept as one, and "" takes it away.' },
    },
    required: ['property'],
  },
  description: 'What the node says for the properties of its type.',
} as const;

const typeAt = (doc: Doc, named: string): number =>
  namedIn(
    doc.types,
    named,
    'node type',
    () => undefined,
    one => one.name,
  );
const relationAt = (doc: Doc, named: string): number =>
  namedIn(
    doc.relations,
    named,
    'relation type',
    () => undefined,
    one => one.name,
  );
const nodeAt = (doc: Doc, named: string): number =>
  namedIn(
    doc.nodes,
    named,
    'node',
    one => one.id,
    one => one.name,
  );
/* refuses a name another of the list has */
function free(list: ReadonlyArray<{ name: string }>, name: string, what: string): void {
  if (list.some(one => one.name === name)) {
    throw new Error(`A ${what} is called "${name}" already.`);
  }
}
/* a value as the Properties keep it: a number where it reads as one */
const valueOf = (text: string): GraphValue | undefined => {
  const said = text.trim();
  return said === '' ? undefined : Number.isFinite(Number(said)) ? Number(said) : said;
};
/* sets what a node says for the properties of its type; a property its type does not have is refused */
function setValues(doc: Doc, node: GraphNode, given: unknown): void {
  if (!Array.isArray(given)) {
    return;
  }
  const type = doc.types.find(one => one.name === node.type);
  for (const { property, value } of given as ReadonlyArray<{ property: string; value?: string }>) {
    if (!type?.properties.includes(property)) {
      throw new Error(
        `"${node.type}" has no property "${property}". Its properties are: ${type?.properties.join(', ') || 'none'}; change_type gives it more.`,
      );
    }
    const values = (node.values ??= {});
    const now = valueOf(value ?? '');
    if (now === undefined) {
      drop(values, property);
    } else {
      values[property] = now;
    }
  }
}
/* a relation between two nodes as asked: of a relation type that leads from the type of the one to that of the other */
function edgeOf(doc: Doc, args: Args): [string, string, string] {
  const [from, to] = [doc.nodes[nodeAt(doc, textArg(args, 'from'))], doc.nodes[nodeAt(doc, textArg(args, 'to'))]];
  const relation = doc.relations[relationAt(doc, textArg(args, 'relation'))];
  if (from.type !== relation.from || to.type !== relation.to) {
    throw new Error(
      `"${relation.name}" leads from a ${relation.from} to a ${relation.to}, not from a ${from.type} to a ${to.type}.`,
    );
  }
  return [from.id, relation.name, to.id];
}
const edgeAt = (doc: Doc, [from, relation, to]: readonly [string, string, string]): number =>
  doc.edges.findIndex(edge => edge[0] === from && edge[1] === relation && edge[2] === to);
const many = (count: number, what: string): string => `${count} ${what}${count === 1 ? '' : 's'}`;

/* What the agent is told of the document: its types, its relation types and its nodes. */
export function describe(doc: Doc): string {
  const count = new Map<string, number>();
  for (const [, name] of doc.edges) {
    count.set(name, (count.get(name) ?? 0) + 1);
  }
  return [
    `Node types (${doc.types.length}):`,
    ...doc.types.map(
      one =>
        `- ${one.name} (${one.colour}), ${many(doc.nodes.filter(node => node.type === one.name).length, 'node')}; properties: ${one.properties.join(', ') || 'none'}${one.link ? `; defined by item ${one.link}` : ''}`,
    ),
    `Relation types (${doc.relations.length}):`,
    ...doc.relations.map(
      one => `- ${one.name}: from ${one.from} to ${one.to}, ${many(count.get(one.name) ?? 0, 'relation')}`,
    ),
    `Nodes (${doc.nodes.length}), with ${many(doc.edges.length, 'relation')} between them:`,
    ...doc.nodes.slice(0, MOST_NODES).map(one => {
      const values = Object.entries(one.values ?? {}).map(([property, value]) => `${property} ${value}`);
      return `- ${one.type} "${one.name}" (id ${one.id})${values.length ? `: ${values.join(', ')}` : ''}`;
    }),
    doc.nodes.length > MOST_NODES ? `… and ${doc.nodes.length - MOST_NODES} more: find them with ask.` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  {
    ...fn<Doc>(
      'ask',
      'Asks the graph a question in the language of graph queries, and answers the rows it finds.',
      { query: { type: 'string', description: 'The query.' } },
      ['query'],
      (doc, args) => ({ said: foundSaid(askedOf(doc, textArg(args, 'query'))) }),
    ),
    prepares: () => loaded(),
  },
  fn(
    'add_type',
    'Adds a node type.',
    {
      name: { type: 'string', description: 'Its name, which no other type has.' },
      colour: COLOUR,
      properties: PROPERTIES,
      link: LINK,
    },
    ['name'],
    (before, args) => {
      const doc = copyOf(before);
      const name = textArg(args, 'name');
      free(doc.types, name, 'node type');
      const link = textArg(args, 'link', true);
      doc.types.push({
        name,
        colour: textArg(args, 'colour', true) || COLOURS[doc.types.length % COLOURS.length],
        properties: [...new Set(textsArg(args, 'properties').filter(Boolean))],
        ...(link ? { link } : {}),
      });
      return { document: doc, said: `Added the node type "${name}".`, label: `Add ${name}` };
    },
  ),
  fn(
    'change_type',
    'Changes the name, the colour, the properties or the link of a node type; what is not given stays, and its nodes and relation types follow a new name.',
    {
      type: TYPE,
      name: { type: 'string', description: 'What it is called from now on.' },
      colour: COLOUR,
      properties: { ...PROPERTIES, description: 'All of its properties from now on.' },
      link: LINK,
    },
    ['type'],
    (before, args) => {
      const doc = copyOf(before);
      const at = typeAt(doc, textArg(args, 'type'));
      const type = doc.types[at];
      const name = textArg(args, 'name', true);
      if (name && name !== type.name) {
        free(doc.types, name, 'node type');
        renameType(doc, at, name);
      }
      type.colour = textArg(args, 'colour', true) || type.colour;
      if (args.properties !== undefined) {
        type.properties = [...new Set(textsArg(args, 'properties').filter(Boolean))];
      }
      if (typeof args.link === 'string') {
        type.link = args.link.trim() || undefined;
      }
      return { document: doc, said: `Changed the node type "${type.name}".`, label: `Change ${type.name}` };
    },
  ),
  fn(
    'remove_type',
    'Takes a node type away that no node is of, with the relation types from and to it.',
    { type: TYPE },
    ['type'],
    (before, args) => {
      const doc = copyOf(before);
      const at = typeAt(doc, textArg(args, 'type'));
      const { name } = doc.types[at];
      const used = doc.nodes.filter(node => node.type === name).length;
      if (used) {
        throw new Error(`${many(used, 'node')} of the type "${name}" are there: a type that nodes are of stays.`);
      }
      removeType(doc, at);
      return { document: doc, said: `Removed the node type "${name}".`, label: `Remove ${name}` };
    },
  ),
  fn(
    'add_relation_type',
    'Adds a relation type: which relation leads from nodes of one type to nodes of another.',
    {
      name: { type: 'string', description: 'Its name in one word, as measuredBy, which no other relation type has.' },
      from: { ...TYPE, description: 'The node type it leads from.' },
      to: { ...TYPE, description: 'The node type it leads to.' },
    },
    ['name', 'from', 'to'],
    (before, args) => {
      const doc = copyOf(before);
      const name = textArg(args, 'name').replace(/\s+/g, '');
      free(doc.relations, name, 'relation type');
      const [from, to] = ['from', 'to'].map(key => doc.types[typeAt(doc, textArg(args, key))].name);
      doc.relations.push({ name, from, to });
      return { document: doc, said: `Added the relation type "${name}".`, label: `Add ${name}` };
    },
  ),
  fn(
    'change_relation_type',
    'Changes the name of a relation type, or the node types it leads from and to where no relation is of it yet.',
    {
      relation: { type: 'string', description: 'The relation type, by its name.' },
      name: { type: 'string', description: 'What it is called from now on, in one word.' },
      from: { ...TYPE, description: 'The node type it leads from.' },
      to: { ...TYPE, description: 'The node type it leads to.' },
    },
    ['relation'],
    (before, args) => {
      const doc = copyOf(before);
      const at = relationAt(doc, textArg(args, 'relation'));
      const relation = doc.relations[at];
      for (const key of ['from', 'to'] as const) {
        const named = textArg(args, key, true);
        const type = named ? doc.types[typeAt(doc, named)].name : relation[key];
        if (type !== relation[key] && doc.edges.some(edge => edge[1] === relation.name)) {
          throw new Error(`Relations of "${relation.name}" are there: what it leads from and to stays.`);
        }
        relation[key] = type;
      }
      const name = textArg(args, 'name', true).replace(/\s+/g, '');
      if (name && name !== relation.name) {
        free(doc.relations, name, 'relation type');
        renameRelation(doc, at, name);
      }
      return { document: doc, said: `Changed the relation type "${relation.name}".`, label: `Change ${relation.name}` };
    },
  ),
  fn(
    'remove_relation_type',
    'Takes a relation type away that no relation is of.',
    { relation: { type: 'string', description: 'The relation type, by its name.' } },
    ['relation'],
    (before, args) => {
      const doc = copyOf(before);
      const at = relationAt(doc, textArg(args, 'relation'));
      const { name } = doc.relations[at];
      const used = doc.edges.filter(edge => edge[1] === name).length;
      if (used) {
        throw new Error(`${many(used, 'relation')} of "${name}" are there: a relation type that is used stays.`);
      }
      doc.relations.splice(at, 1);
      return { document: doc, said: `Removed the relation type "${name}".`, label: `Remove ${name}` };
    },
  ),
  fn(
    'add_nodes',
    'Adds nodes, each of a node type the graph has, and answers their ids.',
    {
      nodes: {
        type: 'array',
        minItems: 1,
        maxItems: MOST_IMPORTED,
        items: {
          type: 'object',
          properties: { type: TYPE, name: { type: 'string', description: 'Its name.' }, values: VALUES },
          required: ['type', 'name'],
        },
        description: 'The nodes.',
      },
    },
    ['nodes'],
    (before, args) => {
      const doc = copyOf(before);
      const ids = doc.nodes.map(node => node.id);
      const made: string[] = [];
      const { taken, refused } = importEach(args, 'nodes', given => {
        const type = doc.types[typeAt(doc, textArg(given, 'type'))].name;
        const node: GraphNode = { id: newShortGuidBeside(ids), type, name: textArg(given, 'name') };
        setValues(doc, node, given.values);
        doc.nodes.push(node);
        ids.push(node.id);
        made.push(`"${node.name}" (id ${node.id})`);
      });
      return {
        document: doc,
        said: [`Added ${many(taken, 'node')}: ${made.join(', ')}.`, refusedSaid(refused)].filter(Boolean).join(' '),
        label: taken === 1 ? 'Add node' : `Add ${taken} nodes`,
      };
    },
  ),
  fn(
    'change_node',
    'Changes the name, the type or the properties of a node; what is not given stays.',
    { node: NODE, name: { type: 'string', description: 'What it is called from now on.' }, type: TYPE, values: VALUES },
    ['node'],
    (before, args) => {
      const doc = copyOf(before);
      const node = doc.nodes[nodeAt(doc, textArg(args, 'node'))];
      node.name = textArg(args, 'name', true) || node.name;
      const type = textArg(args, 'type', true);
      if (type) {
        node.type = doc.types[typeAt(doc, type)].name;
      }
      setValues(doc, node, args.values);
      return { document: doc, said: `Changed "${node.name}".`, label: `Change ${node.name}` };
    },
  ),
  fn('remove_node', 'Takes a node away, with its relations.', { node: NODE }, ['node'], (before, args) => {
    const doc = copyOf(before);
    const { id, name } = doc.nodes[nodeAt(doc, textArg(args, 'node'))];
    removeNode(doc, id);
    return { document: doc, said: `Removed "${name}".`, label: `Remove ${name}` };
  }),
  fn(
    'add_relations',
    'Relates nodes: each relation leads from a node to a node, and is of a relation type between their types.',
    {
      relations: {
        type: 'array',
        minItems: 1,
        maxItems: MOST_IMPORTED,
        items: {
          type: 'object',
          properties: {
            from: NODE,
            relation: { type: 'string', description: 'The relation type, by its name.' },
            to: NODE,
          },
          required: ['from', 'relation', 'to'],
        },
        description: 'The relations.',
      },
    },
    ['relations'],
    (before, args) => {
      const doc = copyOf(before);
      const { taken, refused } = importEach(args, 'relations', given => {
        const edge = edgeOf(doc, given);
        if (edgeAt(doc, edge) >= 0) {
          throw new Error('that relation is there already');
        }
        doc.edges.push(edge);
      });
      return {
        document: doc,
        said: [`Added ${many(taken, 'relation')}.`, refusedSaid(refused)].filter(Boolean).join(' '),
        label: taken === 1 ? 'Add relation' : `Add ${taken} relations`,
      };
    },
  ),
  fn(
    'remove_relation',
    'Takes a relation between two nodes away.',
    { from: NODE, relation: { type: 'string', description: 'The relation type, by its name.' }, to: NODE },
    ['from', 'relation', 'to'],
    (before, args) => {
      const doc = copyOf(before);
      const [from, to] = ['from', 'to'].map(key => doc.nodes[nodeAt(doc, textArg(args, key))].id);
      const at = edgeAt(doc, [from, textArg(args, 'relation'), to]);
      if (at < 0) {
        throw new Error('There is no such relation between them.');
      }
      doc.edges.splice(at, 1);
      return { document: doc, said: 'Removed the relation.', label: 'Remove relation' };
    },
  ),
];

export const agent: AgentForm<Doc> = {
  name: 'knowledge_graph',
  about: `A knowledge graph keeps things as nodes, each of a node type with properties of its own, and the relations between them, each of a relation type that leads from one node type to another. Add the types before the nodes, and the nodes before what relates them. Graph queries and graph views under it ask it questions. ${QUERY_ABOUT}`,
  read: source => ({ ...form.empty(), ...((source.trim() ? form.text.read(source) : {}) as Partial<Doc>) }),
  write: form.text.write,
  describe,
  functions: withMeta(functions, meta),
};
