/* What the agent a person set is told of a knowledge graph by the tools made of it: what a query finds in it, in words
   and lines a model reads well, and what is wrong with a query, before it is written. */
import type { KnowledgeGraphDocument } from './graph';
import { ask, type Found } from './query';

/* the most rows and nodes one answer lists */
const MOST_SAID = 200;

/** What a text finds in a graph, or refused with what is wrong with the text, as a query that is run is. */
export function askedOf(graph: Readonly<KnowledgeGraphDocument>, text: string): Found {
  const found = ask(graph, text);
  if ('error' in found) {
    throw new Error(`That is no query: ${found.error}`);
  }
  return found;
}

/** What a query found, as a table of lines, a bar between its cells. */
export function foundSaid(found: Found): string {
  const rows = found.rows.slice(0, MOST_SAID);
  return [
    `Found ${found.rows.length} row${found.rows.length === 1 ? '' : 's'}, of ${found.nodes.length} nodes:`,
    found.columns.join(' | '),
    ...rows.map(row => row.map(cell => String(cell.value)).join(' | ')),
    found.rows.length > rows.length ? `… and ${found.rows.length - rows.length} more rows.` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/** The nodes a query found, each by its id, its type and its name. */
export function nodesSaid(graph: Readonly<KnowledgeGraphDocument>, found: Found): string {
  const ids = new Set(found.nodes);
  const nodes = graph.nodes.filter(node => ids.has(node.id));
  return [
    `Nodes (${nodes.length}):`,
    ...nodes.slice(0, MOST_SAID).map(node => `- ${node.type} "${node.name}" (id ${node.id})`),
    nodes.length > MOST_SAID ? `… and ${nodes.length - MOST_SAID} more.` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/** How a query is written, for the agent. */
export const QUERY_ABOUT =
  "A query is written as MATCH (a:Customer {segment: 'business'})-[:signs]->(k:Contract) WHERE k.tariff = 'peak' RETURN a.name AS customer, count(k) AS contracts ORDER BY contracts DESC LIMIT 10: nodes in round brackets with a name, a type and what their properties are, relations in square ones by their names, and WHERE, RETURN, ORDER BY and LIMIT where they are needed. Its types and relations are those of the knowledge graph it is in.";
