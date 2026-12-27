/* What a Wardley map offers the agent a person set (src/core/platform/service/agent.ts): its components with how visible
   and how evolved each is and what it needs, and the functions that add, change and take away components and needs,
   as a person does them on the canvas and in the Properties. A component is named by its name, or by its id where
   Link gave it one. Nothing here reads a disk. */
import type { AgentForm, AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  agentFunction as fn,
  copyOf,
  importEach,
  MOST_IMPORTED,
  namedIn,
  numberArg,
  refusedSaid,
  textArg,
  withMeta,
} from '../../../../../../core/platform/service/agent-kit';
import type { WardleyComponent, WardleyDocument } from '../../document';
import { removeComponent, stageOf } from '../../client/operations';
import { meta } from './meta';
import { nth } from '../../../../../../core/platform/present';

type Doc = WardleyDocument;
type Args = Readonly<Record<string, unknown>>;

const COMPONENT = { type: 'string', description: 'The component, by its name or its id.' } as const;
const VISIBILITY = {
  type: 'number',
  minimum: 0,
  maximum: 1,
  description: 'How visible it is to the user: from 0, invisible, to 1, the user.',
} as const;
const EVOLUTION = {
  type: 'number',
  minimum: 0,
  maximum: 1,
  description:
    'How evolved it is: genesis up to 0.25, custom built up to 0.5, product and rental up to 0.75, commodity and utility up to 1.',
} as const;
const EVOLVING = { ...EVOLUTION, description: 'Where its evolution is going, from 0 to 1, where it moves.' } as const;
const USER = { type: 'boolean', description: 'true for a user the value chain starts with.' } as const;
const LINK = {
  type: 'string',
  description: 'The id of the item it leads to, as list_items gives it; "" for none.',
} as const;

const placeOf = (doc: Doc, named: string): number =>
  namedIn(
    doc.components,
    named,
    'component',
    one => one.id,
    one => one.name,
  );
const names = (doc: Doc, places: readonly number[]): string =>
  places.map(at => `"${doc.components[at]?.name ?? at}"`).join(', ');
const place = (value: number): number => Math.round(value * 100) / 100;

/* refuses a name another component has: two of one name cannot be told apart */
function free(doc: Doc, name: string, own = -1): void {
  if (doc.components.some((one, at) => at !== own && one.name.toLowerCase() === name.toLowerCase())) {
    throw new Error(`A component is called "${name}" already.`);
  }
}
/* sets what is given of a component; what is not given stays */
function set(component: WardleyComponent, args: Args): void {
  const [visibility, evolution, evolving] = ['visibility', 'evolution', 'evolving'].map(name => numberArg(args, name));
  if (visibility !== undefined) {
    component.visibility = place(visibility);
  }
  if (evolution !== undefined) {
    component.evolution = place(evolution);
  }
  if (evolving !== undefined) {
    component.evolving = place(evolving);
  }
  if (args.stays === true) {
    delete component.evolving;
  }
  if (args.user === true) {
    component.user = true;
  } else if (args.user === false) {
    delete component.user;
  }
  if (typeof args.link === 'string') {
    component.link = args.link.trim() || undefined;
  }
}
/* one component needs another: refused where it does already, or where the other needs it */
function need(doc: Doc, from: string, to: string): void {
  const [one, other] = [placeOf(doc, from), placeOf(doc, to)];
  if (one === other) {
    throw new Error('A component does not need itself.');
  }
  if (doc.needs.some(([a, b]) => (a === one && b === other) || (a === other && b === one))) {
    throw new Error(`${names(doc, [one, other])} are joined already.`);
  }
  doc.needs.push([one, other]);
}

/* What the agent is told of the document: its components from the user down, each with what it needs. */
export function describe(doc: Doc): string {
  const order = doc.components
    .map((_, at) => at)
    .sort((a, b) => nth(doc.components, b).visibility - nth(doc.components, a).visibility);
  return [
    `Components (${doc.components.length}), the most visible first:`,
    ...order.map(at => {
      const one = nth(doc.components, at);
      const needs = doc.needs.filter(([from]) => from === at).map(([, to]) => to);
      return [
        `- "${one.name}"${one.id ? ` (id ${one.id})` : ''}${one.user ? ', a user' : ''}: visibility ${one.visibility}, evolution ${one.evolution} (${stageOf(one.evolution)})`,
        one.evolving === undefined ? '' : `, evolving to ${one.evolving} (${stageOf(one.evolving)})`,
        needs.length ? `; needs ${names(doc, needs)}` : '',
        one.link ? `; leads to item ${one.link}` : '',
      ].join('');
    }),
  ].join('\n');
}

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'add_components',
    'Adds components to the map, and what needs what: a whole value chain in one call.',
    {
      components: {
        type: 'array',
        minItems: 1,
        maxItems: MOST_IMPORTED,
        items: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'Its name, which no other component has.' },
            visibility: VISIBILITY,
            evolution: EVOLUTION,
            evolving: EVOLVING,
            user: USER,
            link: LINK,
            needs: {
              type: 'array',
              items: { type: 'string' },
              description: 'The components it needs, by their names: those on the map, or others of this call.',
            },
          },
          required: ['name', 'visibility', 'evolution'],
        },
        description: 'The components, each with a place on the map.',
      },
    },
    ['components'],
    (before, args) => {
      const doc = copyOf(before);
      const needs: Array<[string, string]> = [];
      const { taken, refused } = importEach(args, 'components', given => {
        const name = textArg(given, 'name');
        free(doc, name);
        const made: WardleyComponent = { name, visibility: 0.5, evolution: 0.5 };
        set(made, given);
        doc.components.push(made);
        needs.push(
          ...(Array.isArray(given.needs) ? given.needs : []).map((to): [string, string] => [name, String(to)]),
        );
      });
      const missed: string[] = [];
      for (const [from, to] of needs) {
        try {
          need(doc, from, to);
        } catch (error) {
          missed.push(`"${from}" needs "${to}": ${error instanceof Error ? error.message : String(error)}`);
        }
      }
      return {
        document: doc,
        said: [
          `Added ${taken} component${taken === 1 ? '' : 's'} and ${needs.length - missed.length} of what they need.`,
          refusedSaid(refused),
          missed.length ? `Not joined: ${missed.join(' ')}` : '',
        ]
          .filter(Boolean)
          .join(' '),
        label: taken === 1 ? 'Add component' : `Add ${taken} components`,
      };
    },
  ),
  fn(
    'change_component',
    'Changes the name, the place or the rest of a component; what is not given stays.',
    {
      component: COMPONENT,
      name: { type: 'string', description: 'What it is called from now on.' },
      visibility: VISIBILITY,
      evolution: EVOLUTION,
      evolving: EVOLVING,
      stays: { type: 'boolean', description: 'true takes away where it is evolving to.' },
      user: USER,
      link: LINK,
    },
    ['component'],
    (before, args) => {
      const doc = copyOf(before);
      const at = placeOf(doc, textArg(args, 'component'));
      const component = nth(doc.components, at);
      const name = textArg(args, 'name', true);
      if (name) {
        free(doc, name, at);
        component.name = name;
      }
      set(component, args);
      return { document: doc, said: `Changed "${component.name}".`, label: `Change ${component.name}` };
    },
  ),
  fn(
    'remove_component',
    'Takes a component off the map, with what it needs and what needs it.',
    { component: COMPONENT },
    ['component'],
    (before, args) => {
      const doc = copyOf(before);
      const at = placeOf(doc, textArg(args, 'component'));
      const { name } = nth(doc.components, at);
      removeComponent(doc, at);
      return { document: doc, said: `Removed "${name}".`, label: `Remove ${name}` };
    },
  ),
  fn(
    'add_need',
    'Says that a component needs another, drawn as a line between them.',
    { component: COMPONENT, needs: { type: 'string', description: 'The component it needs, by its name or its id.' } },
    ['component', 'needs'],
    (before, args) => {
      const doc = copyOf(before);
      need(doc, textArg(args, 'component'), textArg(args, 'needs'));
      return { document: doc, said: 'Joined them.', label: 'Add need' };
    },
  ),
  fn(
    'remove_need',
    'Takes away that a component needs another.',
    {
      component: COMPONENT,
      needs: { type: 'string', description: 'The component it needs now, by its name or its id.' },
    },
    ['component', 'needs'],
    (before, args) => {
      const doc = copyOf(before);
      const [one, other] = [placeOf(doc, textArg(args, 'component')), placeOf(doc, textArg(args, 'needs'))];
      const left = doc.needs.filter(([a, b]) => !(a === one && b === other));
      if (left.length === doc.needs.length) {
        throw new Error(`"${nth(doc.components, one).name}" does not need "${nth(doc.components, other).name}".`);
      }
      doc.needs = left;
      return { document: doc, said: 'It needs it no longer.', label: 'Remove need' };
    },
  ),
];

const isDocument = (value: unknown): value is Doc =>
  typeof value === 'object' &&
  value !== null &&
  Array.isArray((value as Doc).components) &&
  Array.isArray((value as Doc).needs);

export const agent: AgentForm<Doc> = {
  name: 'wardley_map',
  about:
    'A Wardley map shows the value chain of a user need: components placed by how visible they are to the user (visibility, 1 at the top) and how evolved they are (evolution, from genesis at 0 to commodity at 1), with a line from each component to what it needs. Start with a user near visibility 0.95 and what they need below, and place what a component needs lower than the component itself.',
  read: source => {
    const doc: unknown = source.trim() ? JSON.parse(source) : { components: [], needs: [] };
    if (!isDocument(doc)) {
      throw new Error('A Wardley map has components and what they need.');
    }
    return doc;
  },
  write: doc => JSON.stringify(doc, null, 2) + '\n',
  describe,
  functions: withMeta(functions, meta),
};
