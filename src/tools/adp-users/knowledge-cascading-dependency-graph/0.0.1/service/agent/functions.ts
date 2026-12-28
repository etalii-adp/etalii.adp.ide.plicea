/* What the agent can do with a cascading dependency graph. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  type Args,
  CRITICAL,
  DEPENDENCY,
  type Doc,
  ELEMENT,
  KNOCKOUT,
  ROUTE,
  WARNING,
  dependencyNamed,
  elementNamed,
  flagArg,
  layOut,
  nameOf,
  percentArg,
  relate,
  routeArg,
  setCascade,
  statesSaid,
} from './describe';
import {
  MOST_IMPORTED,
  agentFunction,
  copyOf,
  importEach,
  numberArg,
  refusedSaid,
  textArg,
  textsArg,
} from '../../../../../../core/platform/service/agent-kit';
import {
  addDependency,
  addElement,
  attached,
  elementAt,
  placeForNew,
  removeElement,
  setRoute,
  turn,
  whyNotDependency,
} from '../../client/operations';
import { leading, nth, present } from '../../../../../../core/platform/present';
import { STRAIGHT } from '../../disk/values';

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
      const element = nth(graph.elements, at);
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
        const id = nth(graph.elements, at).id;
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
        for (const named of textsArg(nth(args.elements as Args[], place - 1), 'inputs')) {
          try {
            const input = keys.get(named) ?? nth(graph.elements, elementNamed(graph, named)).id;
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
      const element = nth(graph.elements, at);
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
      const element = nth(graph.elements, at);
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
      const why = whyNotDependency(graph, nth(graph.elements, from).id, nth(graph.elements, to).id);
      if (why) {
        throw new Error(why);
      }
      if (
        graph.dependencies.some(
          one => one.from === nth(graph.elements, from).id && one.to === nth(graph.elements, to).id,
        )
      ) {
        throw new Error(`"${nth(graph.elements, to).name}" depends on "${nth(graph.elements, from).name}" already.`);
      }
      const place = Number(addDependency(graph, from, to).slice(2));
      if (route) {
        setRoute(graph, [place], route);
      }
      const made = nth(graph.dependencies, place);
      return {
        document: doc,
        said: `"${nth(graph.elements, to).name}" depends on "${nth(graph.elements, from).name}" now (dependency ${made.id}). ${statesSaid(graph)}`,
        label: `${nth(graph.elements, to).name} depends on ${nth(graph.elements, from).name}`,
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
      const one = nth(graph.dependencies, at);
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
      const [one] = leading(graph.dependencies.splice(at, 1), 1);
      return {
        document: doc,
        said: `"${nameOf(graph, one.to)}" no longer depends on "${nameOf(graph, one.from)}". ${statesSaid(graph)}`,
        label: 'Remove dependency',
      };
    },
  ),
];
