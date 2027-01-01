/* Sets a field of the header of a LilyPond text. Where the field and its value begin and end is told by the grammar, so
   that a value of any shape, as a markup with groups in groups, is replaced whole and nothing else is touched. */
import type { Token, Tree } from '@etalii/lark';
import { type Node, isToken, isTree, kids } from './reading/read';
import { readLily } from './reading/syntax';

const startOf = (node: Node): number => (isTree(node) ? node.meta.startPos : node.startPos) ?? 0;
const endOf = (node: Node): number => (isTree(node) ? node.meta.endPos : node.endPos) ?? 0;

/* the group of the first \header of a tree: one of the text itself before one of a \score or \book in it */
function headerOf(tree: Tree): Tree | undefined {
  const nodes = kids(tree);
  const own = nodes.find((node, at) => isTree(node) && isToken(nodes[at - 1], 'COMMAND', '\\header'));
  if (own && isTree(own)) {
    return own;
  }
  for (const node of nodes) {
    const inside = isTree(node) ? headerOf(node) : undefined;
    if (inside) {
      return inside;
    }
  }
  return undefined;
}
const UNIT = /^\\(?:mm|cm|in|pt|bp|dd|cc)$/;
/* the nodes of the value that stands at a place: one, or a number with the sign before it or the unit after it */
function valueEnd(nodes: readonly Node[], at: number): number {
  const number = isToken(nodes[at], 'DIR') && isToken(nodes[at + 1], 'NUMBER') ? at + 1 : at;
  const unit = nodes[number + 1];
  return isToken(nodes[number], 'NUMBER') && isToken(unit, 'COMMAND') && UNIT.test(unit.value) ? number + 1 : number;
}
/* where a field of a header and its value are written */
function fieldIn(header: Tree, field: string): { start: number; end: number } | undefined {
  const nodes = kids(header);
  const at = nodes.findIndex(
    (node, index) =>
      isToken(node) && (node.value === field || node.value === `"${field}"`) && isToken(nodes[index + 1], 'SIGN', '='),
  );
  const first = nodes[at];
  const last = at < 0 ? undefined : nodes[valueEnd(nodes, at + 2)];
  return first && last && !isToken(last, 'RBRACE') ? { start: startOf(first), end: endOf(last) } : undefined;
}
const quoted = (value: string): string => `"${value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;

/** A text with a field of its header set to a value in plain words, or taken away where the value is empty; undefined
    where there is nothing to take away. */
export function withHeader(text: string, field: string, value: string): string | undefined {
  const { tree, fault } = readLily(text);
  if (!tree) {
    throw new Error(`The score cannot be read at line ${fault.line}: ${fault.message}`);
  }
  const written = `${field} = ${quoted(value)}`;
  const header = headerOf(tree);
  const there = header && fieldIn(header, field);
  if (there) {
    if (value) {
      return text.slice(0, there.start) + written + text.slice(there.end);
    }
    /* the line goes with it where nothing else is on it */
    const before = /\n[ \t]*$/.exec(text.slice(0, there.start));
    const alone = before && /^[ \t]*(?:\r?\n|$)/.test(text.slice(there.end));
    return text.slice(0, alone ? before.index : there.start) + text.slice(there.end);
  }
  if (!value) {
    return undefined;
  }
  if (header) {
    const close = kids(header).at(-1) as Token;
    const inside = text.slice(0, startOf(close)).trimEnd();
    return `${inside}\n  ${written}\n${text.slice(startOf(close))}`;
  }
  const version = /\\version\s*"[^"]*"\s*\n?/.exec(text);
  const at = version ? version.index + version[0].length : 0;
  return `${text.slice(0, at)}\\header {\n  ${written}\n}\n${text.slice(at)}`;
}
