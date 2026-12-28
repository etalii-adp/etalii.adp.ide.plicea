/* What the agent is told of a cascading dependency graph, and how it names an element and lays one out. */
import type { DocumentIdentity } from '../../../../../ide/ide-hierarchy/0.0.1/disk/public';
import type { CascadingDocument, CascadingRoute } from '../../document';
import { namedIn, textArg, textsArg } from '../../../../../../core/platform/service/agent-kit';
import {
  STEP,
  addDependency,
  elementAt,
  findingsOf,
  setCritical,
  setKnockout,
  setWarning,
  whyNotDependency,
} from '../../format/operations';
import { LEAST, MOST, ROUTES } from '../../disk/values';
import { STATES, cascade, whySaid } from '../../format/cascade';
import { nth } from '../../../../../../core/platform/present';

/* what the agent reads and changes: what identifies the file, and the graph */
export interface Doc {
  identity: DocumentIdentity;
  graph: CascadingDocument;
}
export type Args = Readonly<Record<string, unknown>>;

/* the place of an element, by its id or its name */
export const elementNamed = (graph: CascadingDocument, named: string): number =>
  namedIn(
    graph.elements,
    named,
    'element',
    one => one.id,
    one => one.name,
  );
export const nameOf = (graph: CascadingDocument, id: string): string =>
  graph.elements[elementAt(graph, id)]?.name ?? `${id} (no such element)`;
/* the place of a dependency: by its id, or by its two elements */
export function dependencyNamed(graph: CascadingDocument, args: Args): number {
  const id = textArg(args, 'dependency', true);
  if (id) {
    const at = graph.dependencies.findIndex(one => one.id === id);
    if (at < 0) {
      throw new Error(`No dependency has the id "${id}".`);
    }
    return at;
  }
  const [from, to] = [textArg(args, 'from', true), textArg(args, 'to', true)];
  if (!from || !to) {
    throw new Error('Name a dependency by its id (dependency), or by its two elements (from and to).');
  }
  const [input, dependent] = [
    nth(graph.elements, elementNamed(graph, from)).id,
    nth(graph.elements, elementNamed(graph, to)).id,
  ];
  const at = graph.dependencies.findIndex(one => one.from === input && one.to === dependent);
  if (at < 0) {
    throw new Error(`"${nameOf(graph, dependent)}" does not depend on "${nameOf(graph, input)}".`);
  }
  return at;
}

/* a threshold in percent, a whole number from 0 to 100, where one is given */
export function percentArg(args: Args, name: string): number | undefined {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'number' && Number.isInteger(value) && value >= LEAST && value <= MOST) {
    return value;
  }
  throw new Error(`${name} is a whole number from ${LEAST} to ${MOST}, a percentage.`);
}
/* true or false, where it is given */
export function flagArg(args: Args, name: string): boolean | undefined {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'boolean') {
    return value;
  }
  throw new Error(`${name} is true or false.`);
}

/* the graph in words */
export function describe(doc: Doc): string {
  const { graph } = doc;
  const states = cascade(graph);
  const lines: string[] = [
    `Elements (${graph.elements.length}), each with its id, its place (x, y of its top left corner), its thresholds, its state and why, and its inputs (the elements it depends on):`,
  ];
  if (!graph.elements.length) {
    lines.push('- none yet');
  }
  for (const element of graph.elements) {
    const worked = states.get(element.id) ?? { state: 'green' as const, inputs: 0, red: 0 };
    const bits = [
      `id ${element.id}`,
      `x ${element.x}, y ${element.y}`,
      `knockout ${element.knockout}%`,
      element.warning !== undefined ? `warning ${element.warning}%` : 'no warning',
      element.critical ? 'critical' : '',
    ].filter(Boolean);
    lines.push(`- "${element.name}" (${bits.join(', ')}): ${STATES[worked.state].label}. ${whySaid(element, worked)}`);
    for (const one of graph.dependencies.filter(dependency => dependency.to === element.id)) {
      lines.push(
        `  - depends on "${nameOf(graph, one.from)}" (dependency ${one.id}${one.route ? `, drawn ${one.route}` : ''})`,
      );
    }
  }
  const findings = findingsOf(graph);
  if (findings.length) {
    lines.push('', 'What is wrong with it:', ...findings.map(finding => `- ${finding.message}`));
  }
  return lines.join('\n');
}

export const ELEMENT = {
  type: 'string',
  description: 'An element: its id, or its name where no other element has that name.',
} as const;
export const DEPENDENCY = { type: 'string', description: 'A dependency, by its id.' } as const;
export const ROUTE = {
  type: 'string',
  description:
    'How the line of a dependency is drawn: straight (where none is said), curve, angled (at right angles) or rounded (at right angles with round corners).',
  enum: [...ROUTES],
} as const;
/* the route an argument names, where it names one */
export function routeArg(args: Args, name: string): CascadingRoute | undefined {
  if (args[name] === undefined) {
    return undefined;
  }
  const route = textArg(args, name);
  if (!(ROUTES as readonly string[]).includes(route)) {
    throw new Error(`${name} is "${route}", and is one of ${ROUTES.join(', ')}.`);
  }
  return route as CascadingRoute;
}
export const KNOCKOUT = {
  type: 'integer',
  minimum: LEAST,
  maximum: MOST,
  description:
    'The knockout threshold in percent: the share of its inputs that must stay healthy (not red). The element is red once the share of healthy inputs is at most this (and one input is red at least). Lower holds out longer. 25 for a new element, so red once three quarters of its inputs are red.',
} as const;
export const WARNING = {
  type: 'integer',
  minimum: LEAST,
  maximum: MOST,
  description:
    'The warning threshold in percent: the element is yellow once the share of its healthy inputs is at most this (and one input is red at least), where it is not red. Keep it above the knockout threshold.',
} as const;
export const CRITICAL = {
  type: 'boolean',
  description: 'true makes the element critical: it is red whatever its inputs are, and red cascades from it.',
} as const;

/* sets the thresholds and whether it is critical, as given */
export function setCascade(graph: CascadingDocument, at: number, args: Args): string[] {
  const said: string[] = [];
  const knockout = percentArg(args, 'knockout');
  const warning = percentArg(args, 'warning');
  const noWarning = flagArg(args, 'no_warning');
  const critical = flagArg(args, 'critical');
  if (warning !== undefined && noWarning) {
    throw new Error('Give warning or no_warning, not both.');
  }
  if (knockout !== undefined) {
    setKnockout(graph, at, knockout);
    said.push(`knockout ${knockout}%`);
  }
  if (warning !== undefined) {
    setWarning(graph, at, warning);
    said.push(`warning ${warning}%`);
  }
  if (noWarning) {
    setWarning(graph, at, null);
    said.push('no warning');
  }
  if (critical !== undefined) {
    setCritical(graph, at, critical);
    said.push(critical ? 'critical' : 'not critical');
  }
  return said;
}
/* makes the dependencies of an element on its inputs, and of the elements that depend on it */
export function relate(graph: CascadingDocument, at: number, args: Args): string[] {
  const said: string[] = [];
  for (const [key, input] of [
    ['inputs', true],
    ['dependents', false],
  ] as const) {
    for (const named of textsArg(args, key)) {
      const other = elementNamed(graph, named);
      const [from, to] = input ? [other, at] : [at, other];
      const why = whyNotDependency(graph, nth(graph.elements, from).id, nth(graph.elements, to).id);
      if (why) {
        throw new Error(why);
      }
      addDependency(graph, from, to);
      said.push(
        input
          ? `depends on "${nth(graph.elements, other).name}"`
          : `"${nth(graph.elements, other).name}" depends on it`,
      );
    }
  }
  return said;
}
/* what the states are after a change, in a sentence: those that are not green */
export function statesSaid(graph: CascadingDocument): string {
  const states = cascade(graph);
  const of = (state: 'red' | 'yellow'): string[] =>
    graph.elements.filter(one => states.get(one.id)?.state === state).map(one => `"${one.name}"`);
  const [red, yellow] = [of('red'), of('yellow')];
  if (!red.length && !yellow.length) {
    return 'Every element is green.';
  }
  return [red.length && `Red: ${red.join(', ')}.`, yellow.length && `Yellow: ${yellow.join(', ')}.`]
    .filter(Boolean)
    .join(' ');
}

/* lays out the elements of an import that were given no place: in columns by how far each is from its inputs among
   them, inputs to the left, one column 220 from the next, on rows from under every element down. A circle is cut where
   it closes. */
export function layOut(graph: CascadingDocument, ids: ReadonlySet<string>, top: number): void {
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
    const inputs = graph.dependencies.filter(one => one.to === id && ids.has(one.from));
    const found = inputs.length ? 1 + Math.max(...inputs.map(one => deep(one.from, going))) : 0;
    going.delete(id);
    depth.set(id, found);
    return found;
  };
  for (const id of ids) {
    deep(id, new Set());
  }
  const rows = new Map<number, number>();
  for (const element of graph.elements) {
    const found = depth.get(element.id);
    if (found === undefined) {
      continue;
    }
    const row = rows.get(found) ?? 0;
    rows.set(found, row + 1);
    element.x = found * STEP.x;
    element.y = top + row * STEP.y;
  }
}
