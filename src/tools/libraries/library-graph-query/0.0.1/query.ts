/* The language a knowledge graph is asked in, and what answers it. A query draws the nodes it looks for with the
   relations between them, says which of them it keeps and what it shows of them:

     MATCH (a:Type {property: 'value'})-[:relation]->(b)<-[:other]-(c), (d)
     WHERE b.property > 400 AND NOT (c.name CONTAINS 'x' OR a.name STARTS WITH 'y')
     RETURN DISTINCT a.name AS first, b, count(c) AS many
     ORDER BY many DESC, first
     LIMIT 10

   Its grammar is written for Lark and read by @etalii/lark, as LALR(1). The parser is loaded when a tool first needs
   it, so a page that shows no graph does not carry it. */
import type { GraphValue } from './graph';
import { QueryError, isTree, reader, trees, word } from './lark';
import type { Tree } from '@etalii/lark';
import { nth } from '../../../../core/platform/present';

export { QueryError } from './lark';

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
  as?: string | undefined;
  type?: string | undefined;
  has: Array<[property: string, value: GraphValue]>;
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
export type Operand = { of: string; field: string } | { value: GraphValue };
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
  order: Array<{ by: Shown; descending: boolean }>;
  limit?: number;
}
const language = reader(GRAMMAR, 'The query', 'A query starts with MATCH.');
/* loads the parser; ready() says whether it is there */
export const loaded = language.loaded;
export const ready = language.ready;

const valueIn = (tree: Tree): GraphValue => {
  const text = word(tree.children[0]) ?? '';
  if (tree.data === 'text') {
    return text.slice(1, -1);
  }
  if (tree.data === 'number') {
    return Number(text);
  }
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
  if (tree.data === 'all') {
    return { all: [conditionOf(nth(parts, 0)), conditionOf(nth(parts, 1))] };
  }
  if (tree.data === 'any') {
    return { any: [conditionOf(nth(parts, 0)), conditionOf(nth(parts, 1))] };
  }
  if (tree.data === 'none') {
    return { none: conditionOf(nth(parts, 0)) };
  }
  return {
    test: tree.data as 'compare' | 'contains' | 'starts',
    sign: tree.children.map(word).find(Boolean) ?? '',
    left: operandOf(nth(parts, 0)),
    right: operandOf(nth(parts, 1)),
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
  const tree = language.read(text);
  const query: Query = { paths: [], distinct: false, order: [] };
  for (const part of trees(tree)) {
    if (part.data === 'match') {
      query.paths = trees(part).map(pathOf);
    } else if (part.data === 'where') {
      query.where = conditionOf(nth(trees(part), 0));
    } else if (part.data === 'returns') {
      query.distinct = !!word(part.children[0]);
      query.returns = trees(part).map(item => shownOf(item.children[0] as Tree, word(item.children[1])));
    } else if (part.data === 'order') {
      query.order = trees(part).map(key => ({
        by: shownOf(key.children[0] as Tree),
        descending: word(key.children[1])?.toLowerCase() === 'desc',
      }));
    } else if (part.data === 'limit') {
      query.limit = Number(word(part.children[0]));
    }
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
  if (unknown) {
    throw new QueryError(`MATCH names no node ${JSON.stringify(unknown)}.`);
  }
  return query;
}
