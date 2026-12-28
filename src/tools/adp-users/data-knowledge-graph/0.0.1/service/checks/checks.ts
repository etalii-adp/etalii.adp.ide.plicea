/* What is wrong in a knowledge graph's graph.adp: its types and nodes, each known by one name or id, the types its
   relations and nodes name, and the relations between nodes, each of which names two nodes and a relation that are
   there. */
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import { checked, listOf, objectOf, text, twice } from '../../../../../../core/platform/service/checking';

const type = objectOf({ name: text, colour: text, properties: listOf(text), link: text }, [
  'name',
  'colour',
  'properties',
]);
const relation = objectOf({ name: text, from: text, to: text }, ['name', 'from', 'to']);
const node = objectOf({ id: text, type: text, name: text }, ['id', 'type', 'name']);

const entriesOf = (list: unknown): unknown[] => (Array.isArray(list) ? list : []);
/* what a member of an entry names, where it names a text that is none of those there are */
function strangers(
  list: unknown,
  path: string,
  members: ReadonlyArray<string | number>,
  there: ReadonlySet<string>,
  what: string,
  found: string[],
): void {
  entriesOf(list).forEach((entry, at) => {
    for (const member of members) {
      const value = (entry as Record<string | number, unknown> | null)?.[member];
      if (typeof value === 'string' && !there.has(value)) {
        const place = typeof member === 'number' ? `[${member}]` : `.${member}`;
        found.push(`${path}[${at}]${place} names the ${what} "${value}", which is not there`);
      }
    }
  });
}

export const checks: DocumentChecks = ({ document }) =>
  checked(
    document,
    objectOf({ types: listOf(type), relations: listOf(relation), nodes: listOf(node), edges: listOf(listOf(text)) }, [
      'types',
      'relations',
      'nodes',
      'edges',
    ]),
    (doc, found) => {
      const types = twice(doc.types, 'types', 'name', found);
      const nodes = twice(doc.nodes, 'nodes', 'id', found);
      const relations = new Set(
        entriesOf(doc.relations).flatMap(one => {
          const name = (one as { name?: unknown } | null)?.name;
          return typeof name === 'string' ? [name] : [];
        }),
      );
      strangers(doc.relations, 'relations', ['from', 'to'], types, 'type', found);
      strangers(doc.nodes, 'nodes', ['type'], types, 'type', found);
      strangers(doc.edges, 'edges', [0, 2], nodes, 'node', found);
      strangers(doc.edges, 'edges', [1], relations, 'relation', found);
    },
  );
