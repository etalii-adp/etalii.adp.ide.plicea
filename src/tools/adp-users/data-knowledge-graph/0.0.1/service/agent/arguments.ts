/* How the agent names a node, a relation and their types, and sets their values. */
import type { GraphNode, GraphValue, KnowledgeGraphDocument } from '../../document';
import { COLOURS } from '../../format/operations';
import { namedIn, textArg } from '../../../../../../core/platform/service/agent-kit';
import { drop } from '../../../../../../core/platform/drop';
import { nonEmpty, nth } from '../../../../../../core/platform/present';

export type Doc = KnowledgeGraphDocument;
type Args = Readonly<Record<string, unknown>>;

/* the most nodes a reading of the graph lists; a query finds the others */
export const MOST_NODES = 400;

export const NODE = {
  type: 'string',
  description: 'The node, by its id, or by its name where no other has it.',
} as const;
export const TYPE = { type: 'string', description: 'The node type, by its name.' } as const;
export const COLOUR = {
  type: 'string',
  enum: [...COLOURS, 'muted'],
  description: 'The colour its nodes are drawn in.',
} as const;
export const PROPERTIES = {
  type: 'array',
  items: { type: 'string' },
  description: 'What a node of the type says of itself beside its name, as voltageLevel.',
} as const;
export const LINK = {
  type: 'string',
  description: 'The id of the item that defines the type, as list_items gives it; "" for none.',
} as const;
export const VALUES = {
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

export const typeAt = (doc: Doc, named: string): number =>
  namedIn(
    doc.types,
    named,
    'node type',
    () => undefined,
    one => one.name,
  );
export const relationAt = (doc: Doc, named: string): number =>
  namedIn(
    doc.relations,
    named,
    'relation type',
    () => undefined,
    one => one.name,
  );
export const nodeAt = (doc: Doc, named: string): number =>
  namedIn(
    doc.nodes,
    named,
    'node',
    one => one.id,
    one => one.name,
  );
/* refuses a name another of the list has */
export function free(list: ReadonlyArray<{ name: string }>, name: string, what: string): void {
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
export function setValues(doc: Doc, node: GraphNode, given: unknown): void {
  if (!Array.isArray(given)) {
    return;
  }
  const type = doc.types.find(one => one.name === node.type);
  for (const { property, value } of given as ReadonlyArray<{ property: string; value?: string }>) {
    if (!type?.properties.includes(property)) {
      throw new Error(
        `"${node.type}" has no property "${property}". Its properties are: ${nonEmpty(type?.properties.join(', ')) ?? 'none'}; change_type gives it more.`,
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
export function edgeOf(doc: Doc, args: Args): [string, string, string] {
  const [from, to] = [
    nth(doc.nodes, nodeAt(doc, textArg(args, 'from'))),
    nth(doc.nodes, nodeAt(doc, textArg(args, 'to'))),
  ];
  const relation = nth(doc.relations, relationAt(doc, textArg(args, 'relation')));
  if (from.type !== relation.from || to.type !== relation.to) {
    throw new Error(
      `"${relation.name}" leads from a ${relation.from} to a ${relation.to}, not from a ${from.type} to a ${to.type}.`,
    );
  }
  return [from.id, relation.name, to.id];
}
