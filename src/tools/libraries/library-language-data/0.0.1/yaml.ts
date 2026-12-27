/* A YAML text as the tree a JSON Schema is checked against (etalii.adp spec 126, research R4): read with the `yaml`
   package, each mapping, sequence and value with where it is written, so that what a schema does not allow is found at
   its place in the text. What YAML has and JSON lacks is read as what it comes to: an alias as what it names, a key
   that is no text as its text. */
import { isAlias, isMap, isPair, isScalar, isSeq, parseDocument, type Document, type Node } from 'yaml';
import type { ASTNode, ObjectASTNode, PropertyASTNode, StringASTNode } from 'vscode-json-languageservice';

type Writable<T> = { -readonly [K in keyof T]: T[K] };

/** A mistake in the form of a YAML text, with where it is, as offsets in the text. */
export interface YamlFault {
  readonly message: string;
  readonly from: number;
  readonly to: number;
  readonly warning: boolean;
}

/** The tree of a YAML text, and the mistakes in its form. */
export interface YamlRead {
  readonly root: ASTNode | undefined;
  readonly faults: readonly YamlFault[];
  readonly document: Document;
}

const rangeOf = (node: Node | null | undefined, fallback: number): [number, number] => {
  const range = node?.range;
  return range ? [range[0], range[1]] : [fallback, fallback];
};

function treeOf(
  node: unknown,
  parent: ASTNode | undefined,
  document: Document,
  at: number,
  depth: number,
): ASTNode | undefined {
  if (depth > 200) {
    return undefined;
  }
  if (isAlias(node)) {
    const [from, to] = rangeOf(node, at);
    const named = treeOf(node.resolve(document), parent, document, from, depth + 1);
    /* what an alias names is found where the alias is written */
    return named ? { ...named, offset: from, length: to - from } : undefined;
  }
  if (isMap(node)) {
    const [from, to] = rangeOf(node, at);
    const one: Writable<ObjectASTNode> = {
      type: 'object',
      ...(parent ? { parent } : {}),
      offset: from,
      length: to - from,
      properties: [],
      children: [],
    };
    for (const pair of node.items) {
      if (!isPair(pair)) {
        continue;
      }
      const key = pair.key as Node | null;
      const [keyFrom, keyTo] = rangeOf(key, from);
      const value = pair.value as Node | null;
      const end = value?.range ? value.range[1] : keyTo;
      const keyNode: Writable<StringASTNode> = {
        type: 'string',
        offset: keyFrom,
        length: keyTo - keyFrom,
        value: isScalar(key) ? String(key.value) : String(key ?? ''),
      };
      const property: Writable<PropertyASTNode> = {
        type: 'property',
        parent: one,
        offset: keyFrom,
        length: Math.max(end, keyTo) - keyFrom,
        children: [],
        keyNode,
      };
      keyNode.parent = property;
      const valued = treeOf(value, property, document, keyTo, depth + 1);
      if (valued) {
        property.valueNode = valued;
      }
      property.children = valued ? [property.keyNode, valued] : [property.keyNode];
      one.properties.push(property);
    }
    one.children = one.properties;
    return one;
  }
  if (isSeq(node)) {
    const [from, to] = rangeOf(node, at);
    const items: ASTNode[] = [];
    const one = {
      type: 'array' as const,
      ...(parent ? { parent } : {}),
      offset: from,
      length: to - from,
      items,
      children: items,
    };
    for (const item of node.items) {
      const made = treeOf(item, one, document, from, depth + 1);
      if (made) {
        items.push(made);
      }
    }
    return one;
  }
  if (isScalar(node)) {
    const [from, to] = rangeOf(node, at);
    const base = { ...(parent ? { parent } : {}), offset: from, length: to - from };
    const value: unknown = node.value;
    if (value === null || value === undefined) {
      return { ...base, type: 'null', value: null };
    }
    if (typeof value === 'boolean') {
      return { ...base, type: 'boolean', value };
    }
    if (typeof value === 'number') {
      return { ...base, type: 'number', value, isInteger: Number.isInteger(value) };
    }
    if (typeof value === 'bigint') {
      return { ...base, type: 'number', value: Number(value), isInteger: true };
    }
    if (value instanceof Date) {
      return { ...base, type: 'string', value: value.toISOString() };
    }
    return { ...base, type: 'string', value: typeof value === 'string' ? value : JSON.stringify(value) };
  }
  return undefined;
}

/** Reads a YAML text as the tree a schema is checked against. */
export function yamlRead(text: string): YamlRead {
  const document = parseDocument(text, { prettyErrors: false, strict: true, uniqueKeys: true });
  const fault =
    (warning: boolean) =>
    (one: { message: string; pos: [number, number] }): YamlFault => ({
      message: one.message,
      from: one.pos[0],
      to: Math.max(one.pos[1], one.pos[0] + 1),
      warning,
    });
  return {
    root: treeOf(document.contents, undefined, document, 0, 0),
    faults: [...document.errors.map(fault(false)), ...document.warnings.map(fault(true))],
    document,
  };
}
