/* The language the features of a layer are kept in, and what answers it. A filter says what a feature has to be for
   it to show, by its properties and by where it is:

     status = 'open' AND homes >= 50
     name CONTAINS 'weide' OR NOT (voltage < 150)
     within('North district') AND near('Lage Weide', 2.5)

   A property is named as it is; name, id and geometry (Point, LineString or Polygon) are properties as well.
   within() keeps what is inside the area of that name, and near() what is no further from the feature of that name
   than so many kilometres. Its grammar is written for Lark and read by @etalii/lark (lark.ts). */
import type { Tree } from '@etalii/lark';
import type { DeepReadonly } from '../../../../../core/client/portal/tool/kit';
import type { GeoFeature, GeoValue } from '../../../../libraries/library-geo/0.0.1/public';
import { isWithin, kmFrom } from '../../../../libraries/library-geo/0.0.1/public';
import { compare, QueryError, reader, trees, word } from '../../../../libraries/library-graph-query/0.0.1/public';
import { nth, present } from '../../../../../core/platform/present';

export const GRAMMAR = String.raw`
start: cond
?cond: both | cond _OR both -> any
?both: negated | both _AND negated -> all
?negated: test | _NOT negated -> none
?test: operand COMPARES operand -> compare
     | operand _CONTAINS operand -> contains
     | operand _STARTS _WITH operand -> starts
     | _WITHIN "(" STRING ")" -> within
     | _NEAR "(" STRING "," NUMBER ")" -> near
     | "(" cond ")"
?operand: value | NAME -> field
?value: STRING -> text | NUMBER -> number | TRUE -> yes | FALSE -> no
_AND: "and"i
_OR: "or"i
_NOT: "not"i
_CONTAINS: "contains"i
_STARTS: "starts"i
_WITH: "with"i
_WITHIN: "within"i
_NEAR: "near"i
TRUE: "true"i
FALSE: "false"i
COMPARES: "<>" | "<=" | ">=" | "=" | "<" | ">"
NAME: /[A-Za-z_][A-Za-z0-9_]*/
STRING: /'[^']*'/ | /"[^"]*"/
NUMBER: /-?\d+(\.\d+)?/
%import common.WS
%ignore WS
`;

type Feature = DeepReadonly<GeoFeature>;
type Operand = { field: string } | { value: GeoValue };
export type Filter =
  | { all: [Filter, Filter] }
  | { any: [Filter, Filter] }
  | { none: Filter }
  | { test: 'compare' | 'contains' | 'starts'; sign: string; left: Operand; right: Operand }
  | { within: string }
  | { near: string; km: number };

const language = reader(GRAMMAR, 'The filter', "A filter says what a feature has to be, as status = 'open'.");
/* loads the parser; ready() says whether it is there */
export const loaded = language.loaded;
export const ready = language.ready;

const quoted = (text: string | undefined): string => (text ?? '').slice(1, -1);
const operandOf = (tree: Tree): Operand => {
  const text = word(tree.children[0]) ?? '';
  if (tree.data === 'field') {
    return { field: text };
  }
  if (tree.data === 'text') {
    return { value: quoted(text) };
  }
  if (tree.data === 'number') {
    return { value: Number(text) };
  }
  return { value: tree.data === 'yes' };
};
const filterOf = (tree: Tree): Filter => {
  const parts = trees(tree);
  if (tree.data === 'all') {
    return { all: [filterOf(nth(parts, 0)), filterOf(nth(parts, 1))] };
  }
  if (tree.data === 'any') {
    return { any: [filterOf(nth(parts, 0)), filterOf(nth(parts, 1))] };
  }
  if (tree.data === 'none') {
    return { none: filterOf(nth(parts, 0)) };
  }
  if (tree.data === 'within') {
    return { within: quoted(word(tree.children[0])) };
  }
  if (tree.data === 'near') {
    return { near: quoted(word(tree.children[0])), km: Number(word(tree.children[1])) };
  }
  return {
    test: tree.data as 'compare' | 'contains' | 'starts',
    sign: tree.children.map(word).find(Boolean) ?? '',
    left: operandOf(nth(parts, 0)),
    right: operandOf(nth(parts, 1)),
  };
};
/* Reads a filter. What is wrong with its text is thrown as a QueryError that says where. */
export const parse = (text: string): Filter => filterOf(nth(trees(language.read(text)), 0));

/* what a feature says for a property: its id and the kind of its geometry are properties as well */
export const valueOf = (feature: Feature, field: string): GeoValue | undefined =>
  field === 'id' ? feature.id : field === 'geometry' ? feature.geometry.type : feature.properties[field];

/* Whether a feature is what a filter says. named finds the feature a name stands for, among everything the map
   knows; a filter that names what is not there is wrong, and says so. */
export function passes(filter: Filter, feature: Feature, named: (name: string) => Feature | undefined): boolean {
  if ('all' in filter) {
    return filter.all.every(one => passes(one, feature, named));
  }
  if ('any' in filter) {
    return filter.any.some(one => passes(one, feature, named));
  }
  if ('none' in filter) {
    return !passes(filter.none, feature, named);
  }
  if ('within' in filter || 'near' in filter) {
    const name = 'within' in filter ? filter.within : filter.near;
    const other = named(name);
    if (!other) {
      throw new QueryError(`Nothing on the map is called ${JSON.stringify(name)}.`);
    }
    if ('near' in filter) {
      return kmFrom(feature, other) <= filter.km;
    }
    if (other.geometry.type !== 'Polygon') {
      throw new QueryError(`${JSON.stringify(name)} is not an area.`);
    }
    return isWithin(feature, other);
  }
  const read = (operand: Operand): GeoValue | undefined =>
    'field' in operand ? valueOf(feature, operand.field) : operand.value;
  const left = read(filter.left);
  const right = read(filter.right);
  if (left === undefined || right === undefined) {
    return false;
  }
  /* a text is looked for in a text whatever its capitals are */
  if (filter.test === 'contains') {
    return String(left).toLowerCase().includes(String(right).toLowerCase());
  }
  if (filter.test === 'starts') {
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
    }[filter.sign as '='],
    "{ '=': order === 0, '<>': order !== 0, '<': order < 0, '<...",
  );
}

/* The features a filter keeps, or what is wrong with the filter. A filter that says nothing keeps them all. */
export function keep(
  text: string | undefined,
  features: readonly Feature[],
  named: (name: string) => Feature | undefined,
): { features: readonly Feature[] } | { error: string } {
  if (!text?.trim()) {
    return { features };
  }
  try {
    const filter = parse(text);
    return { features: features.filter(feature => passes(filter, feature, named)) };
  } catch (error) {
    if (error instanceof QueryError) {
      return { error: error.message };
    }
    throw error;
  }
}
