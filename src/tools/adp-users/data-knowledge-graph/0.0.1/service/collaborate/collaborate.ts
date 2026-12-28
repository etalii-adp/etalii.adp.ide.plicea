/* How a knowledge graph is shared by a collaboration (spec 102): each type, each relation the types have, each node and
   each relation between two nodes an object of its own. */
import type { DocumentPart, Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { form as file } from '../../disk/disk';
import type { KnowledgeGraphDocument } from '../../document';
import { knownAs } from '../../../../../../core/platform/fields';

type Entry = KnowledgeGraphDocument[keyof KnowledgeGraphDocument][number];
const LISTS = ['types', 'relations', 'nodes', 'edges'] as const;

const isDocument = (value: unknown): value is KnowledgeGraphDocument =>
  LISTS.every(list => Array.isArray((value as Partial<KnowledgeGraphDocument> | null)?.[list]));
/* what an entry is known by: a node its id, a type its name, a relation what it is between */
function keyOf(entry: Entry): string {
  if (Array.isArray(entry)) {
    return entry.join(' > ');
  }
  if ('id' in entry) {
    return entry.id;
  }
  return 'from' in entry ? `${entry.from} > ${entry.name} > ${entry.to}` : entry.name;
}

const partsOf = (doc: KnowledgeGraphDocument): DocumentPart[] =>
  LISTS.flatMap(list => doc[list].map((value: Entry) => ({ list, key: keyOf(value), value })));
function docOf(parts: readonly DocumentPart[]): KnowledgeGraphDocument {
  const doc = knownAs<KnowledgeGraphDocument>(
    Object.fromEntries(LISTS.map(list => [list, parts.filter(part => part.list === list).map(part => part.value)])),
  );
  /* a relation whose node another took away meanwhile goes with it */
  const nodes = new Set(doc.nodes.map(node => node.id));
  return { ...doc, edges: doc.edges.filter(([from, , to]) => nodes.has(from) && nodes.has(to)) };
}

export const form: Sharing = kit =>
  kit.partsForm<KnowledgeGraphDocument>({
    kind: 'data-knowledge-graph',
    fileKind: 'adp/data-knowledge-graph@0.0.1',
    called: 'Knowledge graph',
    isDocument,
    empty: file.empty,
    partsOf,
    docOf,
    text: file.text,
  });
