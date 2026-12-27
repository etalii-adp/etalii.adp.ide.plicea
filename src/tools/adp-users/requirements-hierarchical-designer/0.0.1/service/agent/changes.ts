/* The functions with which the agent works on what a requirement document keeps in the registration beside its file, as a
   person does in the menus of the page: its lists of tags, categories and states, with the colour of each member and
   their order, and its stored filters. A member that is renamed or taken away is so in every entry that has it, as one
   step. They are the operations of the designer (format/operations.ts). */
import type { AgentContext, AgentDone, AgentFunction } from '../../../../../../core/platform/service/agent';
import { agentFunction, textArg } from '../../../../../../core/platform/service/agent-kit';
import { readBody } from '../../format/read-body';
import { sameName } from '../../format/body';
import { apply, FILTER_ID } from '../../format/operations';
import { LISTS, membersOf, type Member, type Params } from '../../format/members-of';
import { blockOf, COLOURS, readRegistration, type Registration } from '../../format/registration';
import { namesIn } from '../../../../../../core/platform/fields';

type Doc = string;
type Args = Readonly<Record<string, unknown>>;

/* the lists by the word the agent names them with: their block, and the word of their operations */
const NAMED = {
  tag: { block: 'tags', operation: 'Tag' },
  category: { block: 'categories', operation: 'Category' },
  state: { block: 'states', operation: 'State' },
} as const;
type ListName = keyof typeof NAMED;
const isList = (name: string): name is ListName => Object.hasOwn(NAMED, name);

/* the registration as it is, refused where the file is another tool's */
function registrationNow(context: AgentContext | undefined): Registration {
  const registration = readRegistration(context?.beside);
  if (registration.unreadable) {
    throw new Error(`The registration beside this document is not read: ${registration.unreadable}`);
  }
  return registration;
}
/* the texts after the operations, one after another, as one change */
function changed(
  document: Doc,
  context: AgentContext | undefined,
  steps: ReadonlyArray<readonly [operation: string, target: string, params?: Params]>,
  said: string,
): AgentDone<Doc> {
  registrationNow(context);
  let [body, registration] = [document, context?.beside];
  let label = '';
  for (const [operation, target, params] of steps) {
    const applied = apply({ body, registration, bodyName: context?.file ?? '' }, operation, target, params);
    if (applied.refusal) {
      throw new Error(applied.refusal);
    }
    body = applied.body ?? body;
    registration = applied.registration ?? registration;
    label ||= applied.label;
  }
  return {
    said,
    label,
    ...(body === document ? {} : { document: body }),
    ...(registration === undefined ? {} : { beside: registration }),
  };
}

const listArg = (args: Args): ListName => {
  const name = textArg(args, 'list');
  if (!isList(name)) {
    throw new Error(`list is one of ${Object.keys(NAMED).join(', ')}.`);
  }
  return name;
};
const membersNow = (document: Doc, context: AgentContext | undefined, list: ListName): Member[] =>
  membersOf(readBody(document), registrationNow(context), NAMED[list].block);
function memberNamed(members: readonly Member[], list: ListName, name: string): Member {
  const found = members.find(one => sameName(one.name, name.replace(/^#/, '')));
  if (!found) {
    throw new Error(
      `No ${list} is called ${name}. There ${members.length === 1 ? 'is' : 'are'}: ${members.map(one => one.name).join(', ') || 'none'}.`,
    );
  }
  return found;
}
const filtersNow = (context: AgentContext | undefined) =>
  (blockOf(registrationNow(context), 'filters')?.entries ?? []).filter(one => !one.raw);
function filterNamed(context: AgentContext | undefined, name: string): string {
  const filters = filtersNow(context);
  const found = filters.find(one => sameName(one.key, name));
  if (!found) {
    throw new Error(`No filter is stored as ${name}. Stored are: ${filters.map(one => one.key).join(', ') || 'none'}.`);
  }
  return FILTER_ID + found.key;
}

const LIST = { type: 'string', enum: Object.keys(NAMED), description: 'Which list.' } as const;
const COLOUR = { type: 'string', enum: COLOURS, description: 'The colour it is shown in.' } as const;
const MEMBER = {
  type: 'string',
  minLength: 1,
  maxLength: 60,
  description: 'Its name, one word, as read_lists gives it.',
} as const;
const FILTER = { type: 'string', minLength: 1, maxLength: 80, description: 'The name it is stored under.' } as const;

/** The functions that read and change the lists and the stored filters of a document. */
export const changeFunctions: ReadonlyArray<AgentFunction<Doc>> = [
  agentFunction<Doc>(
    'read_lists',
    'Reads the lists a person chooses from, in their order: the tags, the categories and the states, each with its colour, and the stored filters with their queries.',
    {},
    [],
    (document, _args, context) => {
      const lists = namesIn(NAMED).map(list => {
        const members = membersNow(document, context, list).map(one => `${one.name} (${one.colour})`);
        return `${NAMED[list].block}: ${members.join(', ') || 'none'}`;
      });
      const filters = filtersNow(context).map(one => `- ${one.key}: ${one.value}`);
      return {
        said: [...lists, filters.length ? `Stored filters:\n${filters.join('\n')}` : 'Stored filters: none'].join('\n'),
      };
    },
  ),
  agentFunction<Doc>(
    'add_list_member',
    'Adds a category or a state to its list, at the end. A tag is not added here: giving it to an entry adds it.',
    {
      list: { ...LIST, enum: ['category', 'state'] },
      name: { ...MEMBER, description: 'Its name, one word.' },
      colour: COLOUR,
    },
    ['list', 'name'],
    (document, args, context) => {
      const list = listArg(args);
      const name = textArg(args, 'name');
      return changed(
        document,
        context,
        [[`add${NAMED[list].operation}`, '', { name, colour: textArg(args, 'colour', true) }]],
        `Added the ${list} ${name}.`,
      );
    },
  ),
  agentFunction<Doc>(
    'change_list_member',
    'Changes a tag, a category or a state of its list: its name, in every entry that has it too, its colour, or its place in the list.',
    {
      list: LIST,
      name: MEMBER,
      new_name: { ...MEMBER, description: 'What it is called from then on, one word.' },
      colour: COLOUR,
      after: { ...MEMBER, description: 'The member of the list it comes after.' },
      first: { type: 'boolean', description: 'true to put it first in the list.' },
    },
    ['list', 'name'],
    (document, args, context) => {
      const list = listArg(args);
      const { block, operation } = NAMED[list];
      const members = membersNow(document, context, list);
      const member = memberNamed(members, list, textArg(args, 'name'));
      const [name, colour, after] = [
        textArg(args, 'new_name', true),
        textArg(args, 'colour', true),
        textArg(args, 'after', true),
      ];
      const steps: Array<readonly [string, string, Params?]> = [];
      if (colour) {
        steps.push([`recolour${operation}`, member.id, { colour }]);
      }
      if (after || args.first === true) {
        const other = after ? memberNamed(members, list, after) : undefined;
        if (other === member) {
          throw new Error(`${member.name} does not come after itself.`);
        }
        steps.push([`move${operation}`, member.id, { after: other ? `${LISTS[block].id}/${other.name}` : '' }]);
      }
      if (name) {
        steps.push([`rename${operation}`, member.id, { name }]);
      }
      if (!steps.length) {
        throw new Error('Say what to change: new_name, colour, after or first.');
      }
      return changed(document, context, steps, `Changed the ${list} ${member.name}${name ? `, now ${name}` : ''}.`);
    },
  ),
  agentFunction<Doc>(
    'remove_list_member',
    'Takes a tag, a category or a state out of its list, and away from every entry that has it.',
    { list: LIST, name: MEMBER },
    ['list', 'name'],
    (document, args, context) => {
      const list = listArg(args);
      const member = memberNamed(membersNow(document, context, list), list, textArg(args, 'name'));
      return changed(
        document,
        context,
        [[`delete${NAMED[list].operation}`, member.id]],
        `The ${list} ${member.name} is gone.`,
      );
    },
  ),
  agentFunction<Doc>(
    'store_filter',
    'Stores a query under a name, for a person to narrow the page with: words, #tag, category:name, @state, item:words and sort:key (number, title, tag, category or state), as "#legal @proposed sort:number".',
    {
      name: FILTER,
      query: { type: 'string', minLength: 1, maxLength: 400, description: 'The query.' },
    },
    ['name', 'query'],
    (document, args, context) => {
      const name = textArg(args, 'name');
      return changed(
        document,
        context,
        [['storeFilter', '', { name, query: textArg(args, 'query') }]],
        `Stored the filter ${name}.`,
      );
    },
  ),
  agentFunction<Doc>(
    'rename_filter',
    'Gives a stored filter another name.',
    { name: FILTER, new_name: { ...FILTER, description: 'The name it is stored under from then on.' } },
    ['name', 'new_name'],
    (document, args, context) => {
      const [name, to] = [textArg(args, 'name'), textArg(args, 'new_name')];
      return changed(
        document,
        context,
        [['renameFilter', filterNamed(context, name), { name: to }]],
        `The filter ${name} is called ${to} now.`,
      );
    },
  ),
  agentFunction<Doc>(
    'remove_filter',
    'Takes a stored filter away.',
    { name: FILTER },
    ['name'],
    (document, args, context) => {
      const name = textArg(args, 'name');
      return changed(document, context, [['removeFilter', filterNamed(context, name)]], `The filter ${name} is gone.`);
    },
  ),
];
