/* The nodes of the parser, as the readers of a module look at them. */
import { present } from '../../../../../../core/platform/present';

/* a node of the tree of the parser, as this reads it: by its type */
export interface Node {
  readonly type: string;
  readonly start?: number | null;
  readonly end?: number | null;
  readonly loc?: { readonly start: { readonly line: number } } | null;
  readonly [key: string]: unknown;
}

export const isNode = (value: unknown): value is Node =>
  typeof value === 'object' && value !== null && typeof (value as { type?: unknown }).type === 'string';

export const node = (of: Node, key: string): Node | undefined => {
  const value = of[key];
  return isNode(value) ? value : undefined;
};

/* a part the parser gives every such node */
export const must = (of: Node, key: string): Node => present(node(of, key), `The ${key} of ${of.type}`);

export const nodes = (of: Node, key: string): Node[] => {
  const value = of[key];
  return Array.isArray(value) ? value.filter(isNode) : [];
};

export const text = (of: Node | undefined, key: string): string | undefined => {
  const value = of?.[key];
  return typeof value === 'string' ? value : undefined;
};

/* what a type is that no object of the program answers for */
export const VALUES: ReadonlySet<string> = new Set(
  'TSStringKeyword TSNumberKeyword TSBooleanKeyword TSBigIntKeyword TSSymbolKeyword TSNullKeyword TSUndefinedKeyword TSVoidKeyword TSNeverKeyword TSLiteralType TSFunctionType TSConstructorType TSTypeLiteral TSTemplateLiteralType TSUnionType TSTupleType'.split(
    ' ',
  ),
);

export const PLAIN: ReadonlySet<string> = new Set(
  'Date URL RegExp Map Set WeakMap Record Buffer Uint8Array Error Function String Number Boolean'.split(' '),
);

export const LISTS: ReadonlySet<string> = new Set(['Array', 'ReadonlyArray', 'Set', 'ReadonlySet', 'Iterable']);

/* what a type is that says another one */
export const AROUND: ReadonlySet<string> = new Set([
  'Promise',
  'Readonly',
  'Partial',
  'Required',
  'NonNullable',
  'Awaited',
]);

export const NOTHING: ReadonlySet<string> = new Set(['TSUndefinedKeyword', 'TSNullKeyword', 'TSVoidKeyword']);
