/* What the agent is told of a dependency graph, and how it names a node and lays them out. */
import type { DependencyDocument, DependencyState } from '../../document';
import { namedIn, textArg, textsArg } from '../../../../../../core/platform/service/agent-kit';
import { STATES, STEP, addDependency, findingsOf, nodeOf, whyNotDependency } from '../../format/operations';
import { drop } from '../../../../../../core/platform/drop';
import { nth } from '../../../../../../core/platform/present';

export type Doc = DependencyDocument;
export type Args = Readonly<Record<string, unknown>>;

/* the place of a node, by its id or its label */
export const nodeNamed = (doc: Doc, named: string): number =>
  namedIn(
    doc.elements,
    named,
    'node',
    node => node.id,
    node => node.label,
  );
/* the place of a dependency: by its id, or by the nodes it joins */
export function dependencyNamed(doc: Doc, args: Args): number {
  const id = textArg(args, 'dependency', true);
  if (id) {
    const at = doc.relations.findIndex(relation => relation.id === id);
    if (at < 0) {
      throw new Error(`No dependency has the id "${id}". ${dependenciesSaid(doc)}`);
    }
    return at;
  }
  const [from, to] = [textArg(args, 'from', true), textArg(args, 'to', true)];
  if (!from || !to) {
    throw new Error('Name a dependency by its id (dependency), or by its two nodes (from and to).');
  }
  const [one, other] = [nth(doc.elements, nodeNamed(doc, from)).id, nth(doc.elements, nodeNamed(doc, to)).id];
  const at = doc.relations.findIndex(relation => relation.from === one && relation.to === other);
  if (at < 0) {
    throw new Error(`"${labelOf(doc, one)}" does not depend on "${labelOf(doc, other)}".`);
  }
  return at;
}
export const labelOf = (doc: Doc, id: string): string => doc.elements[nodeOf(doc, id)]?.label ?? `${id} (no such node)`;
const dependenciesSaid = (doc: Doc): string =>
  doc.relations.length
    ? `The dependencies are: ${doc.relations.map(relation => `${relation.id} (${labelOf(doc, relation.from)} on ${labelOf(doc, relation.to)})`).join(', ')}.`
    : 'There are no dependencies yet.';

/* how far a node is, where one is given; undefined where none is */
export function stateArg(args: Args): DependencyState | undefined {
  const value = args.state;
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'string' && Object.hasOwn(STATES, value)) {
    return value as DependencyState;
  }
  throw new Error(`state is one of ${Object.keys(STATES).join(', ')}.`);
}
/* a row, a whole number, where one is given */
export function rowArg(args: Args): number | undefined {
  const value = args.row;
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'number' && Number.isSafeInteger(value)) {
    return value;
  }
  throw new Error('row is a whole number: 0 is the top row, and a larger one is further down.');
}

/* the graph in words: its nodes, where each is and what it depends on, and what is wrong with it */
export function describe(doc: Doc): string {
  const lines: string[] = [
    `Nodes (${doc.elements.length}), each with its id, its place (x across, row down) and what it depends on:`,
  ];
  if (!doc.elements.length) {
    lines.push('- none yet');
  }
  for (const node of doc.elements) {
    const on = doc.relations.filter(relation => relation.from === node.id);
    const bits = [
      `id ${node.id}`,
      `x ${node.x}, row ${node.row}`,
      node.state ? `state ${node.state}` : '',
      node.owner ? `owner ${JSON.stringify(node.owner)}` : '',
      node.link ? `link: ${node.link}` : '',
    ].filter(Boolean);
    lines.push(`- "${node.label}" (${bits.join(', ')})`);
    for (const relation of on) {
      lines.push(
        `  - depends on "${labelOf(doc, relation.to)}" (dependency ${relation.id}${relation.label ? `, ${JSON.stringify(relation.label)}` : ''})`,
      );
    }
  }
  const findings = findingsOf(doc);
  if (findings.length) {
    lines.push('', 'What is wrong with it:', ...findings.map(finding => `- ${finding.message}`));
  }
  return lines.join('\n');
}

export const NODE = {
  type: 'string',
  description: 'A node: its id, or its label where no other node has that label.',
} as const;
export const DEPENDENCY = { type: 'string', description: 'A dependency, by its id.' } as const;
export const STATE = {
  type: 'string',
  enum: Object.keys(STATES),
  description: 'How far it is: todo, doing, blocked or done.',
} as const;

/* sets what a node says besides its label and place, as given: an empty text takes an owner or a link away */
export function setDetails(doc: Doc, at: number, args: Args): string[] {
  const node = nth(doc.elements, at);
  const said: string[] = [];
  const state = stateArg(args);
  if (state) {
    node.state = state;
    said.push(`state ${state}`);
  }
  for (const key of ['owner', 'link'] as const) {
    const value = args[key];
    if (value === undefined || value === null) {
      continue;
    }
    if (typeof value !== 'string') {
      throw new Error(`${key} is a text; "" takes it away.`);
    }
    if (value.trim()) {
      node[key] = value.trim();
    } else {
      drop(node, key);
    }
    said.push(value.trim() ? `its ${key} set` : `its ${key} taken away`);
  }
  return said;
}
/* makes the dependencies of one node on those named, and of those named on it; refused where one cannot be */
export function relate(doc: Doc, at: number, args: Args): string[] {
  const said: string[] = [];
  for (const [key, on] of [
    ['depends_on', true],
    ['depended_on_by', false],
  ] as const) {
    for (const named of textsArg(args, key)) {
      const other = nodeNamed(doc, named);
      const [from, to] = on ? [at, other] : [other, at];
      const why = whyNotDependency(doc, nth(doc.elements, from).id, nth(doc.elements, to).id);
      if (why) {
        throw new Error(why);
      }
      addDependency(doc, from, to);
      said.push(
        on ? `depends on "${nth(doc.elements, other).label}"` : `"${nth(doc.elements, other).label}" depends on it`,
      );
    }
  }
  return said;
}

/* Lays out the nodes of an import that were given no place: in columns by how far each is from depending on nothing
   among them, so that what depends on something stands to its left, one column 240 from the next, on rows from the
   first free one down. A loop of dependencies is cut where it closes. */
export function layOut(doc: Doc, ids: ReadonlySet<string>, firstRow: number): void {
  if (!ids.size) {
    return;
  }
  const depth = new Map<string, number>();
  const deep = (id: string, going: Set<string>): number => {
    const known = depth.get(id);
    if (known !== undefined) {
      return known;
    }
    if (going.has(id)) {
      return 0;
    }
    going.add(id);
    const on = doc.relations.filter(relation => relation.from === id && ids.has(relation.to));
    const found = on.length ? 1 + Math.max(...on.map(relation => deep(relation.to, going))) : 0;
    going.delete(id);
    depth.set(id, found);
    return found;
  };
  for (const id of ids) {
    deep(id, new Set());
  }
  const deepest = Math.max(...depth.values());
  const rows = new Map<number, number>();
  for (const node of doc.elements) {
    const found = depth.get(node.id);
    if (found === undefined) {
      continue;
    }
    const row = rows.get(found) ?? 0;
    rows.set(found, row + 1);
    node.x = (deepest - found) * STEP;
    node.row = firstRow + row;
  }
}
