/* Finds what a query asks for in a graph. */
import type { GraphEdge, GraphNode, GraphValue } from './graph';
import { type Condition, type NodePattern, type Operand, type Path, type Query, type Shown, parse } from './query';
import { nth, present } from '../../../../core/platform/present';
import { QueryError } from './lark';

/* the nodes of a graph and what relates them, as a query reads them */
export interface ReadGraph {
  readonly nodes: ReadonlyArray<Readonly<GraphNode>>;
  readonly edges: ReadonlyArray<Readonly<GraphEdge>>;
}
/* one way a query fits the graph: the node each name stands for, and every node and relation it went over */
interface Match {
  bound: Record<string, Readonly<GraphNode>>;
  nodes: string[];
  edges: number[];
}
/* a cell of what a query found: what it shows, and the node it is of */
export interface Cell {
  value: GraphValue | '';
  node?: string;
}
/* What a query found: a table, and the nodes its rows are made of, by their ids. */
export interface Found {
  columns: string[];
  rows: Cell[][];
  nodes: string[];
}
/* no more ways than this are followed, so a query that fits everything still answers */
const MOST = 20000;

/* what a node says for a property: its name, its type and its id are properties as well */
export const valueOf = (node: Readonly<GraphNode>, field: string): GraphValue | undefined =>
  field === 'name' ? node.name : field === 'type' ? node.type : field === 'id' ? node.id : node.values?.[field];

function matchesOf(graph: ReadGraph, paths: readonly Path[]): Match[] {
  const byId = new Map(graph.nodes.map(node => [node.id, node]));
  const out = new Map<string, number[]>();
  const into = new Map<string, number[]>();
  graph.edges.forEach(([from, , to], i) => {
    out.set(from, [...(out.get(from) ?? []), i]);
    into.set(to, [...(into.get(to) ?? []), i]);
  });
  const fits = (node: Readonly<GraphNode>, pattern: NodePattern): boolean =>
    (!pattern.type || node.type === pattern.type) &&
    pattern.has.every(([property, value]) => valueOf(node, property) === value);
  /* a name stands for one node in all of a query */
  const place = (match: Match, pattern: NodePattern, node: Readonly<GraphNode>, edge?: number): Match | null => {
    const was = pattern.as ? match.bound[pattern.as] : undefined;
    if (was && was !== node) {
      return null;
    }
    return {
      bound: pattern.as ? { ...match.bound, [pattern.as]: node } : match.bound,
      nodes: [...match.nodes, node.id],
      edges: edge === undefined ? match.edges : [...match.edges, edge],
    };
  };
  let count = 0;
  const follow = (match: Match, path: Path, at: number, node: Readonly<GraphNode>): Match[] => {
    if (at === path.nodes.length - 1) {
      return ++count > MOST ? [] : [match];
    }
    const step = nth(path.steps, at);
    const next = nth(path.nodes, at + 1);
    const ways: Array<[edge: number, other: string]> = [];
    if (step.way !== 'back') {
      for (const i of out.get(node.id) ?? []) {
        ways.push([i, nth(graph.edges, i)[2]]);
      }
    }
    if (step.way !== 'forth') {
      for (const i of into.get(node.id) ?? []) {
        ways.push([i, nth(graph.edges, i)[0]]);
      }
    }
    return ways.flatMap(([i, otherId]) => {
      const other = byId.get(otherId);
      /* a relation is gone over once in one way of fitting */
      if (!other || match.edges.includes(i) || !fits(other, next)) {
        return [];
      }
      if (step.relations.length && !step.relations.includes(nth(graph.edges, i)[1])) {
        return [];
      }
      const placed = place(match, next, other, i);
      return placed ? follow(placed, path, at + 1, other) : [];
    });
  };
  let found: Match[] = [{ bound: {}, nodes: [], edges: [] }];
  for (const path of paths) {
    found = found.flatMap(match => {
      const first = nth(path.nodes, 0);
      const known = first.as ? match.bound[first.as] : undefined;
      return (known ? [known] : graph.nodes)
        .filter(node => fits(node, first))
        .flatMap(node => {
          const placed = place(match, first, node);
          return placed ? follow(placed, path, 0, node) : [];
        });
    });
  }
  return found;
}

const holds = (condition: Condition, match: Match): boolean => {
  if ('all' in condition) {
    return condition.all.every(one => holds(one, match));
  }
  if ('any' in condition) {
    return condition.any.some(one => holds(one, match));
  }
  if ('none' in condition) {
    return !holds(condition.none, match);
  }
  const read = (operand: Operand): GraphValue | undefined =>
    'of' in operand
      ? valueOf(present(match.bound[operand.of], 'match.bound[operand.of]'), operand.field)
      : operand.value;
  const left = read(condition.left);
  const right = read(condition.right);
  if (left === undefined || right === undefined) {
    return false;
  }
  /* a text is looked for in a text whatever its capitals are */
  if (condition.test === 'contains') {
    return String(left).toLowerCase().includes(String(right).toLowerCase());
  }
  if (condition.test === 'starts') {
    return String(left).toLowerCase().startsWith(String(right).toLowerCase());
  }
  const order = compare(left, right);
  return present(
    {
      '=': order === 0,
      '<>': order !== 0,
      '<': order < 0,
      '<=': order <= 0,
      '>': order > 0,
      '>=': order >= 0,
    }[condition.sign as '='],
    "{ '=': order === 0, '<>': order !== 0, '<': order < 0, '<...",
  );
};
/* numbers by their size, everything else as texts */
export const compare = (a: GraphValue | '', b: GraphValue | ''): number =>
  typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b));

/* Answers a query from a graph. */
export function find(graph: ReadGraph, query: Query): Found {
  let matches = matchesOf(graph, query.paths);
  if (query.where) {
    const where = query.where;
    matches = matches.filter(match => holds(where, match));
  }
  /* a query that says nothing of what it shows, shows every node it names */
  const shown =
    query.returns ??
    [...new Set(query.paths.flatMap(path => path.nodes.flatMap(node => node.as ?? [])))].map((of): Shown => ({
      what: 'whole',
      of,
      as: of,
    }));
  const cell = (one: Shown, match: Match): Cell => {
    const node = present(match.bound[one.of], 'match.bound[one.of]');
    return { value: one.what === 'field' ? (valueOf(node, one.field ?? '') ?? '') : node.name, node: node.id };
  };
  const counted = shown.some(one => one.what === 'count');
  let rows: Array<{ cells: Cell[]; of: Match[] }>;
  if (counted) {
    /* the rows that agree in everything but what is counted are one row */
    const groups = new Map<string, { cells: Cell[]; of: Match[] }>();
    for (const match of matches) {
      const cells = shown.map((one): Cell => (one.what === 'count' ? { value: 0 } : cell(one, match)));
      const key = JSON.stringify(cells.map(one => [one.value, one.node]));
      const group = groups.get(key) ?? { cells, of: [] };
      group.of.push(match);
      groups.set(key, group);
    }
    rows = [...groups.values()];
    for (const row of rows) {
      shown.forEach((one, i) => {
        if (one.what === 'count') {
          row.cells[i] = {
            value: new Set(row.of.map(match => present(match.bound[one.of], 'match.bound[one.of]').id)).size,
          };
        }
      });
    }
  } else {
    rows = matches.map(match => ({ cells: shown.map(one => cell(one, match)), of: [match] }));
  }
  if (query.distinct) {
    const seen = new Set<string>();
    rows = rows.filter(row => {
      const key = JSON.stringify(row.cells.map(one => one.value));
      return !seen.has(key) && !!seen.add(key);
    });
  }
  if (query.order.length) {
    const keys = query.order.map(({ by, descending }) => {
      const column = shown.findIndex(
        one =>
          (by.what === 'whole' && one.as === by.of) ||
          (one.what === by.what && one.of === by.of && one.field === by.field),
      );
      if (column < 0 && (counted || by.what === 'count')) {
        throw new QueryError(`ORDER BY ${by.as} is not something RETURN shows.`);
      }
      return {
        read: (row: (typeof rows)[number]) => (column < 0 ? cell(by, nth(row.of, 0)) : nth(row.cells, column)).value,
        descending,
      };
    });
    rows = [...rows].sort((a, b) => {
      for (const key of keys) {
        const order = compare(key.read(a), key.read(b));
        if (order) {
          return key.descending ? -order : order;
        }
      }
      return 0;
    });
  }
  if (query.limit !== undefined) {
    rows = rows.slice(0, query.limit);
  }
  return {
    columns: shown.map(one => one.as),
    rows: rows.map(row => row.cells),
    nodes: [...new Set(rows.flatMap(row => row.of.flatMap(match => match.nodes)))],
  };
}

/* What a text asks of a graph, or what is wrong with the text. */
export function ask(graph: ReadGraph, text: string): Found | { error: string } {
  try {
    return find(graph, parse(text));
  } catch (error) {
    if (error instanceof QueryError) {
      return { error: error.message };
    }
    throw error;
  }
}
/* the part of a graph that some of its nodes make: those nodes, and every relation between two of them */
export function partOf(graph: ReadGraph, ids: readonly string[]): ReadGraph {
  const keep = new Set(ids);
  return {
    nodes: graph.nodes.filter(node => keep.has(node.id)),
    edges: graph.edges.filter(([from, , to]) => keep.has(from) && keep.has(to)),
  };
}
