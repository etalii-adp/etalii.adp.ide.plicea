/* What the cascading dependency graph offers the agent a person set (src/core/platform/service/agent.ts): the graph in words,
   its elements with where they are, their thresholds, whether they are critical, the state each is in and why, and
   what each depends on; and the functions that add, change, move and take away its elements and dependencies, as a
   person does them on the canvas. An element is named by its id, or by its name where no other element has that name;
   a dependency by its id, or by its two elements. Every argument is checked for what it is before anything changes,
   and a mistake is answered in words. Nothing here reads a disk. */
import type { AgentForm, AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  agentFunction,
  copyOf,
  importEach,
  MOST_IMPORTED,
  namedIn,
  numberArg,
  refusedSaid,
  textArg,
  textsArg,
  withMeta,
} from '../../../../../../core/platform/service/agent-kit';
import { meta } from './meta';
import type { CascadingDocument } from '../../document';
import type { DocumentIdentity } from '../../../../../ide/ide-hierarchy/0.0.1/disk/public';
import { readCascading, writeCascading } from '../../disk/disk';
import { LEAST, MOST, ROUTES, STRAIGHT } from '../../disk/values';
import type { CascadingRoute } from '../../document';
import {
  addDependency,
  addElement,
  attached,
  elementAt,
  findingsOf,
  placeForNew,
  removeElement,
  setCritical,
  setKnockout,
  setRoute,
  setWarning,
  STEP,
  turn,
  whyNotDependency,
} from '../../client/operations';
import { cascade, STATES, whySaid } from '../../client/cascade';
import { present } from '../../../../../../core/platform/present';

/* what the agent reads and changes: what identifies the file, and the graph */
interface Doc {
  identity: DocumentIdentity;
  graph: CascadingDocument;
}
type Args = Readonly<Record<string, unknown>>;

/* the place of an element, by its id or its name */
const elementNamed = (graph: CascadingDocument, named: string): number =>
  namedIn(
    graph.elements,
    named,
    'element',
    one => one.id,
    one => one.name,
  );
const nameOf = (graph: CascadingDocument, id: string): string =>
  graph.elements[elementAt(graph, id)]?.name ?? `${id} (no such element)`;
/* the place of a dependency: by its id, or by its two elements */
function dependencyNamed(graph: CascadingDocument, args: Args): number {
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
  const [input, dependent] = [graph.elements[elementNamed(graph, from)].id, graph.elements[elementNamed(graph, to)].id];
  const at = graph.dependencies.findIndex(one => one.from === input && one.to === dependent);
  if (at < 0) {
    throw new Error(`"${nameOf(graph, dependent)}" does not depend on "${nameOf(graph, input)}".`);
  }
  return at;
}

/* a threshold in percent, a whole number from 0 to 100, where one is given */
function percentArg(args: Args, name: string): number | undefined {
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
function flagArg(args: Args, name: string): boolean | undefined {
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

const ELEMENT = {
  type: 'string',
  description: 'An element: its id, or its name where no other element has that name.',
} as const;
const DEPENDENCY = { type: 'string', description: 'A dependency, by its id.' } as const;
const ROUTE = {
  type: 'string',
  description:
    'How the line of a dependency is drawn: straight (where none is said), curve, angled (at right angles) or rounded (at right angles with round corners).',
  enum: [...ROUTES],
} as const;
/* the route an argument names, where it names one */
function routeArg(args: Args, name: string): CascadingRoute | undefined {
  if (args[name] === undefined) {
    return undefined;
  }
  const route = textArg(args, name);
  if (!(ROUTES as readonly string[]).includes(route)) {
    throw new Error(`${name} is "${route}", and is one of ${ROUTES.join(', ')}.`);
  }
  return route as CascadingRoute;
}
const KNOCKOUT = {
  type: 'integer',
  minimum: LEAST,
  maximum: MOST,
  description:
    'The knockout threshold in percent: the share of its inputs that must stay healthy (not red). The element is red once the share of healthy inputs is at most this (and one input is red at least). Lower holds out longer. 25 for a new element, so red once three quarters of its inputs are red.',
} as const;
const WARNING = {
  type: 'integer',
  minimum: LEAST,
  maximum: MOST,
  description:
    'The warning threshold in percent: the element is yellow once the share of its healthy inputs is at most this (and one input is red at least), where it is not red. Keep it above the knockout threshold.',
} as const;
const CRITICAL = {
  type: 'boolean',
  description: 'true makes the element critical: it is red whatever its inputs are, and red cascades from it.',
} as const;

/* sets the thresholds and whether it is critical, as given */
function setCascade(graph: CascadingDocument, at: number, args: Args): string[] {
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
function relate(graph: CascadingDocument, at: number, args: Args): string[] {
  const said: string[] = [];
  for (const [key, input] of [
    ['inputs', true],
    ['dependents', false],
  ] as const) {
    for (const named of textsArg(args, key)) {
      const other = elementNamed(graph, named);
      const [from, to] = input ? [other, at] : [at, other];
      const why = whyNotDependency(graph, graph.elements[from].id, graph.elements[to].id);
      if (why) {
        throw new Error(why);
      }
      addDependency(graph, from, to);
      said.push(input ? `depends on "${graph.elements[other].name}"` : `"${graph.elements[other].name}" depends on it`);
    }
  }
  return said;
}
/* what the states are after a change, in a sentence: those that are not green */
function statesSaid(graph: CascadingDocument): string {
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
function layOut(graph: CascadingDocument, ids: ReadonlySet<string>, top: number): void {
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

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  agentFunction<Doc>(
    'add_element',
    'Adds an element. Without a place it goes to the right of the element named in right_of, and otherwise under every element. It may depend on inputs, and others on it, at once.',
    {
      name: { type: 'string', description: 'What the element is called: a few words.' },
      x: { type: 'number', description: 'The left edge of its box; a box is 150 wide, and 220 apart is roomy.' },
      y: { type: 'number', description: 'The top edge of its box; a box is 110 high, and 160 apart is roomy.' },
      right_of: { ...ELEMENT, description: 'An element it goes to the right of, where x and y are not given.' },
      knockout: KNOCKOUT,
      warning: WARNING,
      critical: CRITICAL,
      inputs: { type: 'array', items: { type: 'string' }, description: 'The elements it depends on.' },
      dependents: { type: 'array', items: { type: 'string' }, description: 'The elements that depend on it.' },
    },
    ['name'],
    (before, args) => {
      const doc = copyOf(before);
      const { graph } = doc;
      const name = textArg(args, 'name');
      const near = textArg(args, 'right_of', true);
      const place = placeForNew(graph, near ? elementNamed(graph, near) : undefined);
      const at = Number(
        addElement(graph, numberArg(args, 'x') ?? place.x, numberArg(args, 'y') ?? place.y, name).slice(2),
      );
      if (flagArg(args, 'no_warning') !== undefined) {
        throw new Error('A new element has no warning unless warning is given.');
      }
      const said = [...setCascade(graph, at, args), ...relate(graph, at, args)];
      const element = graph.elements[at];
      return {
        document: doc,
        said: `Added "${name}" (id ${element.id}) at x ${element.x}, y ${element.y}${said.length ? `, ${said.join(', ')}` : ''}. ${statesSaid(graph)}`,
        label: `Add ${name}`,
      };
    },
  ),
  agentFunction<Doc>(
    'import_elements',
    `Imports many elements at once, as one change, with their thresholds and the inputs each depends on: an element of the graph, or one of the list, wherever it is in it. An element without a place is laid out with the others of the list that have none, under every element, its inputs to its left. One that cannot be added is refused alone, and so is a dependency that cannot be, each with its place in the list and why; the others are imported. ${MOST_IMPORTED} at most in one call.`,
    {
      elements: {
        type: 'array',
        minItems: 1,
        maxItems: MOST_IMPORTED,
        description: 'The elements to import.',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'What the element is called: a few words.' },
            key: {
              type: 'string',
              description:
                'A name of your own for it, unique in this list, by which another element of the list names it in inputs.',
            },
            inputs: {
              type: 'array',
              items: { type: 'string' },
              description:
                'The elements it depends on: of the graph (their ids or names), or of this list (their keys or names).',
            },
            x: { type: 'number', description: 'The left edge of its box, where you place it yourself.' },
            y: { type: 'number', description: 'The top edge of its box, where you place it yourself.' },
            knockout: KNOCKOUT,
            warning: WARNING,
            critical: CRITICAL,
          },
          required: ['name'],
        },
      },
    },
    ['elements'],
    (before, args) => {
      const doc = copyOf(before);
      const { graph } = doc;
      const top = placeForNew(graph).y;
      const made = new Map<number, string>();
      const keys = new Map<string, string>();
      const unplaced = new Set<string>();
      const { taken, refused: refusedElements } = importEach(args, 'elements', (entry, place) => {
        const name = textArg(entry, 'name');
        const key = textArg(entry, 'key', true);
        if (key && keys.has(key)) {
          throw new Error(`the key "${key}" is an earlier element's already.`);
        }
        const [x, y] = [numberArg(entry, 'x'), numberArg(entry, 'y')];
        percentArg(entry, 'knockout');
        percentArg(entry, 'warning');
        flagArg(entry, 'critical');
        textsArg(entry, 'inputs');
        const at = Number(addElement(graph, x ?? 0, y ?? top, name).slice(2));
        setCascade(graph, at, entry);
        const id = graph.elements[at].id;
        made.set(place, id);
        if (key) {
          keys.set(key, id);
        }
        if (x === undefined && y === undefined) {
          unplaced.add(id);
        }
      });
      const refused = [...refusedElements];
      let dependencies = 0;
      for (const [place, id] of made) {
        for (const named of textsArg((args.elements as Args[])[place - 1], 'inputs')) {
          try {
            const input = keys.get(named) ?? graph.elements[elementNamed(graph, named)].id;
            const why = whyNotDependency(graph, input, id);
            if (why) {
              throw new Error(why);
            }
            if (graph.dependencies.some(one => one.from === input && one.to === id)) {
              continue;
            }
            addDependency(graph, elementAt(graph, input), elementAt(graph, id));
            dependencies++;
          } catch (error) {
            refused.push(
              `${place}: its input "${named}" was not made: ${(error instanceof Error ? error.message : String(error)).replace(/\.$/, '')}`,
            );
          }
        }
      }
      layOut(graph, unplaced, top);
      return {
        document: doc,
        said: [
          `Imported ${taken} element${taken === 1 ? '' : 's'}${dependencies ? `, with ${dependencies} dependenc${dependencies === 1 ? 'y' : 'ies'}` : ''}.`,
          statesSaid(graph),
          refusedSaid(refused),
        ]
          .filter(Boolean)
          .join(' '),
        label: `Import ${taken} element${taken === 1 ? '' : 's'}`,
      };
    },
  ),
  agentFunction<Doc>(
    'change_element',
    'Changes an element: its name, its place, its thresholds, or whether it is critical. What is not given stays as it is.',
    {
      element: ELEMENT,
      name: { type: 'string', description: 'What it is called now.' },
      x: { type: 'number', description: 'The left edge of its box.' },
      y: { type: 'number', description: 'The top edge of its box.' },
      knockout: KNOCKOUT,
      warning: WARNING,
      no_warning: {
        type: 'boolean',
        description: 'true takes its warning threshold away, so that it is never yellow.',
      },
      critical: CRITICAL,
    },
    ['element'],
    (before, args) => {
      const doc = copyOf(before);
      const { graph } = doc;
      const at = elementNamed(graph, textArg(args, 'element'));
      const element = graph.elements[at];
      const was = element.name;
      const said: string[] = [];
      const name = textArg(args, 'name', true);
      if (name && name !== was) {
        element.name = name;
        said.push(`it is called "${name}"`);
      }
      const [x, y] = [numberArg(args, 'x'), numberArg(args, 'y')];
      if (x !== undefined) {
        element.x = x;
      }
      if (y !== undefined) {
        element.y = y;
      }
      if (x !== undefined || y !== undefined) {
        said.push(`it is at x ${element.x}, y ${element.y}`);
      }
      said.push(...setCascade(graph, at, args));
      if (!said.length) {
        throw new Error('Say what to change: name, x, y, knockout, warning, no_warning or critical.');
      }
      return {
        document: doc,
        said: `Changed "${was}": ${said.join(', ')}. ${statesSaid(graph)}`,
        label: `Change ${was}`,
      };
    },
  ),
  agentFunction<Doc>(
    'remove_element',
    'Takes an element away, with every dependency on it or of it.',
    { element: ELEMENT },
    ['element'],
    (before, args) => {
      const doc = copyOf(before);
      const { graph } = doc;
      const at = elementNamed(graph, textArg(args, 'element'));
      const element = graph.elements[at];
      const going = attached(graph, at).length;
      removeElement(graph, at);
      return {
        document: doc,
        said: `Took "${element.name}" away${going ? `, with the ${going === 1 ? 'dependency' : `${going} dependencies`} attached to it` : ''}. ${statesSaid(graph)}`,
        label: `Remove ${element.name}`,
      };
    },
  ),
  agentFunction<Doc>(
    'add_dependency',
    'Makes one element depend on another: to depends on from, from is one of its inputs, and what is red at from cascades to to. The graph may run in a circle. An element does not depend on itself, and on another once at most.',
    {
      from: { ...ELEMENT, description: 'The input: the element that is depended on.' },
      to: { ...ELEMENT, description: 'The element that depends on it.' },
      route: ROUTE,
    },
    ['from', 'to'],
    (before, args) => {
      const doc = copyOf(before);
      const { graph } = doc;
      const route = routeArg(args, 'route');
      const [from, to] = [elementNamed(graph, textArg(args, 'from')), elementNamed(graph, textArg(args, 'to'))];
      const why = whyNotDependency(graph, graph.elements[from].id, graph.elements[to].id);
      if (why) {
        throw new Error(why);
      }
      if (graph.dependencies.some(one => one.from === graph.elements[from].id && one.to === graph.elements[to].id)) {
        throw new Error(`"${graph.elements[to].name}" depends on "${graph.elements[from].name}" already.`);
      }
      const place = Number(addDependency(graph, from, to).slice(2));
      if (route) {
        setRoute(graph, [place], route);
      }
      const made = graph.dependencies[place];
      return {
        document: doc,
        said: `"${graph.elements[to].name}" depends on "${graph.elements[from].name}" now (dependency ${made.id}). ${statesSaid(graph)}`,
        label: `${graph.elements[to].name} depends on ${graph.elements[from].name}`,
      };
    },
  ),
  agentFunction<Doc>(
    'turn_dependency',
    'Turns a dependency round: the input depends on what depended on it.',
    {
      dependency: DEPENDENCY,
      from: { ...ELEMENT, description: 'Where no id is given: the input.' },
      to: { ...ELEMENT, description: 'Where no id is given: the element that depends on it.' },
    },
    [],
    (before, args) => {
      const doc = copyOf(before);
      const { graph } = doc;
      const at = dependencyNamed(graph, args);
      turn(graph, at);
      const one = graph.dependencies[at];
      return {
        document: doc,
        said: `"${nameOf(graph, one.to)}" depends on "${nameOf(graph, one.from)}" now. ${statesSaid(graph)}`,
        label: 'Turn dependency round',
      };
    },
  ),
  agentFunction<Doc>(
    'route_dependencies',
    'Changes how the lines of dependencies are drawn: straight, curve, angled or rounded. Names the dependencies by their ids, or all of them.',
    {
      route: ROUTE,
      dependencies: {
        type: 'array',
        items: DEPENDENCY,
        minItems: 1,
        description: 'The dependencies whose lines change, by their ids. Leave it out with all true.',
      },
      all: { type: 'boolean', description: 'true to change the lines of every dependency of the graph.' },
    },
    ['route'],
    (before, args) => {
      const doc = copyOf(before);
      const { graph } = doc;
      const route = present(routeArg(args, 'route'), "routeArg(args, 'route')");
      const all = args.all === undefined ? false : args.all;
      if (typeof all !== 'boolean') {
        throw new Error('all is true or false.');
      }
      const named = args.dependencies === undefined ? [] : textsArg(args, 'dependencies');
      if (all === !!named.length) {
        throw new Error('Name the dependencies by their ids (dependencies), or say all true, and not both.');
      }
      const places = all
        ? graph.dependencies.map((_, at) => at)
        : named.map(id => {
            const at = graph.dependencies.findIndex(one => one.id === id);
            if (at < 0) {
              throw new Error(`No dependency has the id "${id}".`);
            }
            return at;
          });
      setRoute(graph, places, route);
      const count = places.length;
      return {
        document: doc,
        said: `The line${count === 1 ? ' of 1 dependency is' : `s of ${count} dependencies are`} drawn ${route === STRAIGHT ? 'straight' : route} now.`,
        label: `Draw lines ${route}`,
      };
    },
  ),
  agentFunction<Doc>(
    'remove_dependency',
    'Takes a dependency away; its two elements stay.',
    {
      dependency: DEPENDENCY,
      from: { ...ELEMENT, description: 'Where no id is given: the input.' },
      to: { ...ELEMENT, description: 'Where no id is given: the element that depends on it.' },
    },
    [],
    (before, args) => {
      const doc = copyOf(before);
      const { graph } = doc;
      const at = dependencyNamed(graph, args);
      const [one] = graph.dependencies.splice(at, 1);
      return {
        document: doc,
        said: `"${nameOf(graph, one.to)}" no longer depends on "${nameOf(graph, one.from)}". ${statesSaid(graph)}`,
        label: 'Remove dependency',
      };
    },
  ),
];

export const agent: AgentForm<Doc> = {
  name: 'cascading_dependency_graph',
  about:
    'A cascading dependency graph shows how what goes wrong cascades: elements, each a box placed freely (x, y of its top left corner), and dependencies between them; a dependency from one element (the input) to another means the second depends on the first. The graph may run in a circle. Each element is green, yellow or red, worked out by the tool, never set: a critical element is always red; otherwise, with one input red at least, it is red once the share of its inputs that are still healthy (not red) is at most its knockout threshold (25% by default, so red once three quarters of its inputs are red; a lower threshold holds out longer), yellow once that share is at most its warning threshold (where it has one, above the knockout threshold), and green otherwise, so an element without inputs is green unless critical. Red starts at critical elements and cascades along the dependencies. Read a graph before you change it. Name an element by its id where you can.',
  read: source => {
    const read = readCascading(source);
    if ('error' in read) {
      throw new Error(read.error);
    }
    return read;
  },
  write: doc => writeCascading(doc.identity, doc.graph),
  describe,
  functions: withMeta(functions, meta),
};
