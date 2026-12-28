/* What is wrong in the graph.adp of a knowledge graph beside what keeps its tool from reading it: a node or a relation
   of a type that is not there, a relation that leads from or to a node that is not, and a type, a relation or a node
   that is there twice. */
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import {
  type Check,
  checked,
  dangling,
  either,
  flag,
  isObject,
  listOf,
  number,
  objectOf,
  text,
  twice,
} from '../../../../../../core/platform/service/checking';

const value = either(text, number, flag);
/* what a node says of itself, by the names of its properties */
const values: Check = (given, path, found) => {
  if (!isObject(given)) {
    found.push(`${path} is not an object`);
    return;
  }
  for (const [name, one] of Object.entries(given)) {
    value(one, `${path}.${name}`, found);
  }
};
const edge: Check = (given, path, found) => {
  if (!Array.isArray(given) || given.length !== 3 || given.some(part => typeof part !== 'string')) {
    found.push(`${path} is not a relation: the node it leaves, what it is called and the node it leads to`);
  }
};
const GRAPH = objectOf(
  {
    types: listOf(
      objectOf({ name: text, colour: text, properties: listOf(text), link: text }, ['name', 'colour', 'properties']),
    ),
    relations: listOf(objectOf({ name: text, from: text, to: text }, ['name', 'from', 'to'])),
    nodes: listOf(objectOf({ id: text, type: text, name: text, values }, ['id', 'type', 'name'])),
    edges: listOf(edge),
  },
  ['types', 'relations', 'nodes', 'edges'],
);

export const checks: DocumentChecks = ({ document }) =>
  isObject(document)
    ? checked(document, GRAPH, (graph, found) => {
        const types = twice(graph.types, 'types', 'name', found);
        const nodes = twice(graph.nodes, 'nodes', 'id', found);
        const relations = new Set(
          (Array.isArray(graph.relations) ? graph.relations : []).map((one: unknown) => isObject(one) && one.name),
        );
        dangling(graph.relations, 'relations', 'from', types, found, 'the type');
        dangling(graph.relations, 'relations', 'to', types, found, 'the type');
        dangling(graph.nodes, 'nodes', 'type', types, found, 'the type');
        const edges: unknown[] = Array.isArray(graph.edges) ? graph.edges : [];
        edges.forEach((one, at) => {
          const [from, called, to] = Array.isArray(one) ? (one as unknown[]) : [];
          for (const [end, id] of [from, to].entries()) {
            if (typeof id === 'string' && !nodes.has(id)) {
              found.push(`edges[${at}][${end * 2}] names the node "${id}", which is not there`);
            }
          }
          if (typeof called === 'string' && !relations.has(called)) {
            found.push(`edges[${at}][1] names the relation "${called}", which is not there`);
          }
        });
      })
    : ['it does not read as a knowledge graph'];
