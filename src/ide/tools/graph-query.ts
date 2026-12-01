/* The language a knowledge graph is asked in, and what answers it. A query draws the nodes it looks for with the
   relations between them, says which of them it keeps and what it shows of them:

     MATCH (a:Type {property: 'value'})-[:relation]->(b)<-[:other]-(c), (d)
     WHERE b.property > 400 AND NOT (c.name CONTAINS 'x' OR a.name STARTS WITH 'y')
     RETURN DISTINCT a.name AS first, b, count(c) AS many
     ORDER BY many DESC, first
     LIMIT 10

   Its grammar is written for Lark and read by @etalii/lark, as LALR(1). The parser is loaded when a tool first needs
   it, so a page that shows no graph does not carry it. */
import type { Lark, Node, Tree } from '@etalii/lark';
import type { GraphEdge, GraphNode, GraphValue } from '../types';

export const GRAMMAR = String.raw`
start: match where? returns? order? limit?
match: _MATCH path ("," path)*
path: node (link node)*
node: "(" [NAME] [":" NAME] [props] ")"
props: "{" prop ("," prop)* "}"
prop: NAME ":" value
link: "-" [rel] "->" -> forth
    | "<-" [rel] "-" -> back
    | "-" [rel] "-" -> either
rel: "[" [NAME] [":" NAME ("|" NAME)*] "]"
where: _WHERE cond
?cond: both | cond _OR both -> any
?both: negated | both _AND negated -> all
?negated: test | _NOT negated -> none
?test: operand COMPARES operand -> compare
     | operand _CONTAINS operand -> contains
     | operand _STARTS _WITH operand -> starts
     | "(" cond ")"
?operand: value | field
field: NAME "." NAME
returns: _RETURN [DISTINCT] item ("," item)*
item: shown [_AS NAME]
?shown: field | NAME -> whole | _COUNT "(" NAME ")" -> count
order: _ORDER _BY key ("," key)*
key: shown [ASC | DESC]
limit: _LIMIT INT
?value: STRING -> text | NUMBER -> number | TRUE -> yes | FALSE -> no
_MATCH: "match"i
_WHERE: "where"i
_RETURN: "return"i
DISTINCT: "distinct"i
_ORDER: "order"i
_BY: "by"i
_LIMIT: "limit"i
_AND: "and"i
_OR: "or"i
_NOT: "not"i
_AS: "as"i
ASC: "asc"i
DESC: "desc"i
_COUNT: "count"i
_CONTAINS: "contains"i
_STARTS: "starts"i
_WITH: "with"i
TRUE: "true"i
FALSE: "false"i
COMPARES: "<>" | "<=" | ">=" | "=" | "<" | ">"
NAME: /[A-Za-z_][A-Za-z0-9_]*/
STRING: /'[^']*'/ | /"[^"]*"/
NUMBER: /-?\d+(\.\d+)?/
INT: /\d+/
COMMENT: /\/\/[^\n]*/
%import common.WS
%ignore WS
%ignore COMMENT
`;
/* the words of the language, for the editor that highlights them */
export const WORDS =
  'match|where|return|distinct|order by|limit|and|or|not|as|asc|desc|count|contains|starts with|true|false';

/* A node as a query draws it: the name the query knows it by, its type, and what it has to say of itself. */
export interface NodePattern {
  as?: string;
  type?: string;
  has: [property: string, value: GraphValue][];
}
/* a relation as a query draws it: the way it leads, and the relations it may be; none for any */
export interface Step {
  way: 'forth' | 'back' | 'either';
  relations: string[];
}
export interface Path {
  nodes: NodePattern[];
  steps: Step[];
}
type Operand = { of: string; field: string } | { value: GraphValue };
export type Condition =
  | { all: [Condition, Condition] }
  | { any: [Condition, Condition] }
  | { none: Condition }
  | { test: 'compare' | 'contains' | 'starts'; sign: string; left: Operand; right: Operand };
/* what a query shows of what it found: a property of a node, the node itself, or how many of a node there are */
export interface Shown {
  what: 'field' | 'whole' | 'count';
  of: string;
  field?: string;
  as: string;
}
export interface Query {
  paths: Path[];
  where?: Condition;
  returns?: Shown[];
  distinct: boolean;
  order: { by: Shown; descending: boolean }[];
  limit?: number;
}
/* what is wrong with a query, in words for the person who wrote it */
export class QueryError extends Error {}

let parser: Lark | undefined;
let loading: Promise<void> | undefined;
/* loads the parser; ready() says whether it is there */
export const loaded = (): Promise<void> =>
  (loading ??= import('@etalii/lark').then(({ Lark }) => {
    parser = new Lark(GRAMMAR, { parser: 'lalr', maybePlaceholders: true });
  }));
export const ready = (): boolean => !!parser;

const isTree = (node: Node | undefined): node is Tree => !!node && 'data' in node;
const word = (node: Node | undefined): string | undefined => (node && !isTree(node) ? node.value : undefined);
const trees = (tree: Tree): Tree[] => tree.children.filter(isTree);

const valueIn = (tree: Tree): GraphValue => {
  const text = word(tree.children[0]) ?? '';
  if (tree.data === 'text') return text.slice(1, -1);
  if (tree.data === 'number') return Number(text);
  return tree.data === 'yes';
};
const nodeOf = (tree: Tree): NodePattern => {
  const [as, type, props] = tree.children;
  return {
    as: word(as),
    type: word(type),
    has: isTree(props)
      ? trees(props).map(prop => [word(prop.children[0]) ?? '', valueIn(prop.children[1] as Tree)])
      : [],
  };
};
const stepOf = (tree: Tree): Step => {
  const rel = tree.children[0];
  return {
    way: tree.data as Step['way'],
    relations: isTree(rel) ? rel.children.slice(1).flatMap(name => word(name) ?? []) : [],
  };
};
const pathOf = (tree: Tree): Path => {
  const parts = trees(tree);
  return {
    nodes: parts.filter(part => part.data === 'node').map(nodeOf),
    steps: parts.filter(part => part.data !== 'node').map(stepOf),
  };
};
const operandOf = (tree: Tree): Operand =>
  tree.data === 'field'
    ? { of: word(tree.children[0]) ?? '', field: word(tree.children[1]) ?? '' }
    : { value: valueIn(tree) };
const conditionOf = (tree: Tree): Condition => {
  const parts = trees(tree);
  if (tree.data === 'all') return { all: [conditionOf(parts[0]), conditionOf(parts[1])] };
  if (tree.data === 'any') return { any: [conditionOf(parts[0]), conditionOf(parts[1])] };
  if (tree.data === 'none') return { none: conditionOf(parts[0]) };
  return {
    test: tree.data as 'compare' | 'contains' | 'starts',
    sign: tree.children.map(word).find(Boolean) ?? '',
    left: operandOf(parts[0]),
    right: operandOf(parts[1]),
  };
};
const shownOf = (tree: Tree, as?: string): Shown => {
  const of = word(tree.children[0]) ?? '';
  if (tree.data === 'field') {
    const field = word(tree.children[1]) ?? '';
    return { what: 'field', of, field, as: as ?? `${of}.${field}` };
  }
  return tree.data === 'count' ? { what: 'count', of, as: as ?? `count(${of})` } : { what: 'whole', of, as: as ?? of };
};

/* Reads a query. What is wrong with its text is thrown as a QueryError that says where. */
export function parse(text: string): Query {
  if (!parser) throw new QueryError('The language of queries is still on its way.');
  let tree: Tree;
  try {
    tree = parser.parse(text);
  } catch (error) {
    const at = error as { line?: number; column?: number; token?: { type: string; value: string } };
    if (at.line === undefined) throw error;
    const where = `Line ${at.line}, column ${at.column}`;
    if (!at.token) throw new QueryError(`${where}: this is not a sign of the language.`);
    throw new QueryError(
      at.token.type === '$END'
        ? text.trim()
          ? 'The query ends before it is complete.'
          : 'A query starts with MATCH.'
        : `${where}: ${JSON.stringify(at.token.value)} is not expected here.`,
    );
  }
  const query: Query = { paths: [], distinct: false, order: [] };
  for (const part of trees(tree)) {
    if (part.data === 'match') query.paths = trees(part).map(pathOf);
    else if (part.data === 'where') query.where = conditionOf(trees(part)[0]);
    else if (part.data === 'returns') {
      query.distinct = !!word(part.children[0]);
      query.returns = trees(part).map(item => shownOf(item.children[0] as Tree, word(item.children[1])));
    } else if (part.data === 'order')
      query.order = trees(part).map(key => ({
        by: shownOf(key.children[0] as Tree),
        descending: word(key.children[1])?.toLowerCase() === 'desc',
      }));
    else if (part.data === 'limit') query.limit = Number(word(part.children[0]));
  }
  const known = new Set(query.paths.flatMap(path => path.nodes.flatMap(node => node.as ?? [])));
  const names = (condition: Condition): string[] =>
    'all' in condition
      ? condition.all.flatMap(names)
      : 'any' in condition
        ? condition.any.flatMap(names)
        : 'none' in condition
          ? names(condition.none)
          : [condition.left, condition.right].flatMap(operand => ('of' in operand ? operand.of : []));
  const aliases = new Set((query.returns ?? []).map(shown => shown.as));
  const unknown = [
    ...(query.where ? names(query.where) : []),
    ...(query.returns ?? []).map(shown => shown.of),
    ...query.order.filter(key => !(key.by.what === 'whole' && aliases.has(key.by.of))).map(key => key.by.of),
  ].find(name => !known.has(name));
  if (unknown) throw new QueryError(`MATCH names no node ${JSON.stringify(unknown)}.`);
  return query;
}

/* the nodes of a graph and what relates them, as a query reads them */
export interface ReadGraph {
  readonly nodes: readonly Readonly<GraphNode>[];
  readonly edges: readonly Readonly<GraphEdge>[];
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
    if (was && was !== node) return null;
    return {
      bound: pattern.as ? { ...match.bound, [pattern.as]: node } : match.bound,
      nodes: [...match.nodes, node.id],
      edges: edge === undefined ? match.edges : [...match.edges, edge],
    };
  };
  let count = 0;
  const follow = (match: Match, path: Path, at: number, node: Readonly<GraphNode>): Match[] => {
    if (at === path.nodes.length - 1) return ++count > MOST ? [] : [match];
    const step = path.steps[at];
    const next = path.nodes[at + 1];
    const ways: [edge: number, other: string][] = [];
    if (step.way !== 'back') for (const i of out.get(node.id) ?? []) ways.push([i, graph.edges[i][2]]);
    if (step.way !== 'forth') for (const i of into.get(node.id) ?? []) ways.push([i, graph.edges[i][0]]);
    return ways.flatMap(([i, otherId]) => {
      const other = byId.get(otherId);
      /* a relation is gone over once in one way of fitting */
      if (!other || match.edges.includes(i) || !fits(other, next)) return [];
      if (step.relations.length && !step.relations.includes(graph.edges[i][1])) return [];
      const placed = place(match, next, other, i);
      return placed ? follow(placed, path, at + 1, other) : [];
    });
  };
  let found: Match[] = [{ bound: {}, nodes: [], edges: [] }];
  for (const path of paths)
    found = found.flatMap(match => {
      const first = path.nodes[0];
      const known = first.as ? match.bound[first.as] : undefined;
      return (known ? [known] : graph.nodes)
        .filter(node => fits(node, first))
        .flatMap(node => {
          const placed = place(match, first, node);
          return placed ? follow(placed, path, 0, node) : [];
        });
    });
  return found;
}

const holds = (condition: Condition, match: Match): boolean => {
  if ('all' in condition) return condition.all.every(one => holds(one, match));
  if ('any' in condition) return condition.any.some(one => holds(one, match));
  if ('none' in condition) return !holds(condition.none, match);
  const read = (operand: Operand): GraphValue | undefined =>
    'of' in operand ? valueOf(match.bound[operand.of], operand.field) : operand.value;
  const left = read(condition.left);
  const right = read(condition.right);
  if (left === undefined || right === undefined) return false;
  /* a text is looked for in a text whatever its capitals are */
  if (condition.test === 'contains') return String(left).toLowerCase().includes(String(right).toLowerCase());
  if (condition.test === 'starts') return String(left).toLowerCase().startsWith(String(right).toLowerCase());
  const order = compare(left, right);
  return {
    '=': order === 0,
    '<>': order !== 0,
    '<': order < 0,
    '<=': order <= 0,
    '>': order > 0,
    '>=': order >= 0,
  }[condition.sign as '=']!;
};
/* numbers by their size, everything else as texts */
const compare = (a: GraphValue | '', b: GraphValue | ''): number =>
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
    const node = match.bound[one.of];
    return { value: one.what === 'field' ? (valueOf(node, one.field ?? '') ?? '') : node.name, node: node.id };
  };
  const counted = shown.some(one => one.what === 'count');
  let rows: { cells: Cell[]; of: Match[] }[];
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
    for (const row of rows)
      shown.forEach((one, i) => {
        if (one.what === 'count') row.cells[i] = { value: new Set(row.of.map(match => match.bound[one.of].id)).size };
      });
  } else rows = matches.map(match => ({ cells: shown.map(one => cell(one, match)), of: [match] }));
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
      if (column < 0 && (counted || by.what === 'count'))
        throw new QueryError(`ORDER BY ${by.as} is not something RETURN shows.`);
      return {
        read: (row: (typeof rows)[number]) => (column < 0 ? cell(by, row.of[0]) : row.cells[column]).value,
        descending,
      };
    });
    rows = [...rows].sort((a, b) => {
      for (const key of keys) {
        const order = compare(key.read(a), key.read(b));
        if (order) return key.descending ? -order : order;
      }
      return 0;
    });
  }
  if (query.limit !== undefined) rows = rows.slice(0, query.limit);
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
    if (error instanceof QueryError) return { error: error.message };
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
