/* What the Tool builder offers the agent of an .adpt file itself: the file in words, and the functions that change it as a
   person does on the page. What is done with the code of the tool are the calls of the service (service/calls/). */
import type { AgentForm, AgentFunction, AgentParameter } from '../../../../../../core/platform/service/agent';
import { agentFunction, copyOf, textArg, withMeta } from '../../../../../../core/platform/service/agent-kit';
import { form } from '../../disk/disk';
import {
  type Applies,
  APPLIES_TO,
  type BuilderDocument,
  codeFolder,
  COLOURS,
  PLACES,
  RANGE,
  type Reaches,
  TOOL_IS,
  typeOf,
  whole,
} from '../../document';
import { type Details, others, removeNeed, setApplies, setDetails, setNeed, setReaches } from '../../format/edits';
import { findingsOf, isOwnId, isRange, isToolId, isVersion } from '../../format/findings';
import { PURPOSES } from '../../../../../../core/platform/kind/wizard';

const TEXTS = { type: 'array', items: { type: 'string' } } as const;
const text = (description: string): AgentParameter => ({ type: 'string', description });
const texts = (description: string): AgentParameter => ({ ...TEXTS, description });
const flag = (description: string): AgentParameter => ({ type: 'boolean', description });

/* a word of the document (runsOn) as the agent says it (runs_on) */
type Said<Key extends string> = Key extends `${infer Start}${infer Rest}`
  ? `${Start extends Lowercase<Start> ? Start : `_${Lowercase<Start>}`}${Said<Rest>}`
  : '';
const DETAILS: Readonly<Record<Said<keyof Details>, AgentParameter>> = {
  name: text('What a person calls the tool, as Recipe book.'),
  tool: text(
    'Its id: words in lower case with dashes between them, as recipe-book. Its code is in a folder of this name.',
  ),
  version: text(
    'Its version, as 0.0.1. Code is in a folder of each version: tool_builder_new_version makes one of the code there is.',
  ),
  is: {
    type: 'string',
    enum: TOOL_IS,
    description:
      'What it is: a diagram (elements and the relations between them on a canvas), a designer (a form), an editor (typing text), or none (a library, or functions alone).',
  },
  about: text('What it is for, in one sentence. A person and the agent find it by this.'),
  purpose: {
    type: 'string',
    enum: Object.keys(PURPOSES),
    description: `What a person wants to do with it, which it is listed under: ${Object.entries(PURPOSES)
      .map(([key, one]) => `${key} (${one.name})`)
      .join(', ')}.`,
  },
  keywords: texts('Words a person may look for who does not know its name.'),
  tag: text('A word that says how far it is, as preview; none where it is empty.'),
  icon: text('Its icon, by a name tool_builder_find_icons gives.'),
  colour: { type: 'string', enum: COLOURS, description: 'The colour of its icon.' },
  runs_on: {
    type: 'array',
    items: { type: 'string', enum: PLACES },
    minItems: 1,
    description:
      'Where it runs: web is the online version, whose service has no commands and no network of its own, and local is the program on a computer.',
  },
  short: text(
    'What the names of its agent functions begin with, in letters and digits; made of the id where it is empty.',
  ),
  at: {
    type: 'integer',
    minimum: 0,
    description: 'Where it stands in the catalogue; after the tools Plicea comes with where it is left out.',
  },
};
const APPLIES: Readonly<Record<Said<keyof Applies>, AgentParameter>> = {
  to: {
    type: 'string',
    enum: APPLIES_TO,
    description:
      'What it is applied to: file (an item is one file), folder (an item is a folder, whose document is in a file in it), items (a person adds it to items of other kinds with Add Tool), or nothing (a library).',
  },
  file: text(
    'Of a file: how its name ends, as .recipe.yaml, or .adp; a whole name, as Dockerfile, where it is for one file.',
  ),
  also: texts('Of a file: the other endings it may have.'),
  holds: texts('Of a folder: the names of the files in it that hold its document, as recipes.yaml.'),
  kinds: texts(
    'Of items: the kinds it is added to, each by its type, as adp/structure-group for a folder, or git:repository.',
  ),
  takes: texts(
    'The kinds an item of it can hold, each by its name; every kind that goes everywhere where it is left out.',
  ),
  holds_files: flag('Whether plain files can be placed in an item of it.'),
  holds_groups: flag('Whether groups and links can be placed in an item of it.'),
  text: flag('Whether its document is the text of the file as it is, as that of an editor.'),
  everywhere: flag('Whether it can be added anywhere, and not only where a level says that it takes it.'),
  adopts: flag('Whether a file that is there already can be made an item of it.'),
};
const REACHES: Readonly<Record<Said<keyof Reaches>, AgentParameter>> = {
  commands: texts('The commands its service runs on the computer, as git.'),
  hosts: texts('The hosts its service asks over https, as api.example.com.'),
  loopback: flag('Whether it speaks with a program on the same computer.'),
  any_host: flag('Whether it calls addresses a person entered in its documents.'),
  configured_hosts: flag('Whether it asks the hosts its own settings name.'),
};

function describe(read: BuilderDocument): string {
  const doc = whole(read);
  const { applies } = doc;
  const said = Object.entries(applies)
    .filter(([key, value]) => key !== 'to' && value !== undefined)
    .map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(', ') : String(value)}`);
  return [
    `"${doc.name}", ${doc.is === 'none' ? 'a tool that is no diagram, designer or editor' : `a ${doc.is}`}: ${doc.about || 'it does not say what it is for'}`,
    `Id ${doc.tool}, version ${doc.version}, type ${typeOf(doc)}@${doc.version}${doc.from ? `, made of ${doc.from.tool} ${doc.from.version}` : ''}.`,
    `Listed under ${doc.purpose}, found by: ${doc.keywords.join(', ') || 'no words'}. Icon ${doc.icon} in ${doc.colour}. Runs on ${doc.runsOn.join(' and ')}.`,
    `Applied to: ${applies.to}${said.length ? ` (${said.join('; ')})` : ''}.`,
    `Needs:\n${doc.needs.map(one => `- ${one.tool} ${one.range}${one.optional ? ' (runs without it)' : ''}`).join('\n') || '- nothing'}`,
    ...(doc.reaches ? [`Reaches: ${JSON.stringify(doc.reaches)}.`] : []),
    ...(others(doc).length ? [`Says besides: ${others(doc).join(', ')}.`] : []),
    `Its code is in ${codeFolder(doc)} beside this file. tool_builder_state says how it stands, and tool_builder_guide how it is written.`,
    ...findingsOf(read).map(one => `Wrong: ${one.message}`),
  ].join('\n');
}

/* what the agent asks to change, its words (runs_on) as the document has them (runsOn) */
const asked = (args: Readonly<Record<string, unknown>>): Record<string, unknown> => {
  if (!Object.keys(args).length) {
    throw new Error('Say at least one thing to change.');
  }
  return Object.fromEntries(
    Object.entries(args).map(([key, value]) => [
      key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase()),
      value,
    ]),
  );
};
const functions: ReadonlyArray<AgentFunction<BuilderDocument>> = [
  agentFunction(
    'set_details',
    'Says what the tool is called, what it is, what it is for and where it runs. What is left out stays as it is.',
    DETAILS,
    [],
    (before, args) => {
      const change = asked(args) as Details;
      if (change.tool !== undefined && !isOwnId(change.tool)) {
        throw new Error(
          `"${change.tool}" is no id: it is two or more words in lower case with dashes between them, as recipe-book.`,
        );
      }
      if (change.version !== undefined && !isVersion(change.version)) {
        throw new Error(`"${change.version}" is no version, as 0.0.1.`);
      }
      const document = copyOf(before);
      setDetails(document, change);
      return { document, said: describe(document), label: 'Set Details' };
    },
  ),
  agentFunction(
    'set_applies',
    'Says what the tool is applied to: which files, a folder, items of other kinds, or nothing. What is left out stays as it is, and a flag is taken away with false.',
    APPLIES,
    [],
    (before, args) => {
      const document = copyOf(before);
      setApplies(document, asked(args));
      return { document, said: describe(document), label: 'Set What It Is Applied To' };
    },
  ),
  agentFunction(
    'set_reaches',
    'Says what the service of the tool reaches beyond the files of the project, which Plicea holds it to: anything it does not say is refused when it runs. What is left out stays as it is.',
    REACHES,
    [],
    (before, args) => {
      const document = copyOf(before);
      setReaches(document, asked(args));
      return { document, said: describe(document), label: 'Set What It Reaches' };
    },
  ),
  agentFunction(
    'set_need',
    'Names a tool or a library this one is made with, and the versions of it that fit, or changes what is said of one. A tool imports the public files of no tool it does not name.',
    {
      tool: text(
        'The id of the tool, as tool_builder_list_tools gives it, or of another tool that is built in the project.',
      ),
      range: text(`The versions that fit, as npm writes a range; ${RANGE} where it is left out.`),
      optional: flag('true where the tool runs without it.'),
    },
    ['tool'],
    (before, args) => {
      const tool = textArg(args, 'tool');
      const range = textArg(args, 'range', true);
      if (!isToolId(tool) || (range && !isRange(range))) {
        throw new Error(
          isToolId(tool) ? `"${range}" is no range of versions, as ${RANGE}.` : `"${tool}" is no id of a tool.`,
        );
      }
      const document = copyOf(before);
      const need = setNeed(document, tool, {
        ...(range ? { range } : {}),
        ...(typeof args.optional === 'boolean' ? { optional: args.optional } : {}),
      });
      return {
        document,
        said: `It needs ${need.tool} ${need.range}${need.optional ? ', and runs without it' : ''}.`,
        label: `Need ${tool}`,
      };
    },
  ),
  agentFunction(
    'remove_need',
    'Takes a tool out of those this one is made with.',
    { tool: text('The id of the tool.') },
    ['tool'],
    (before, args) => {
      const tool = textArg(args, 'tool');
      if (!whole(before).needs.some(one => one.tool === tool)) {
        throw new Error(`It does not need ${tool}.`);
      }
      const document = copyOf(before);
      removeNeed(document, tool);
      return { document, said: `It no longer needs ${tool}.`, label: `Do Not Need ${tool}` };
    },
  ),
];

export const agent: AgentForm<BuilderDocument> = {
  name: 'tool_builder',
  about:
    'An .adpt file with which a tool of Plicea is made: what the tool is, what it is applied to, and, with the functions on its code, writing, checking, testing, building and loading it. Its code is written with tool_builder_write_files, which makes new files too, and never with write_text or add_file; tool_builder_guide says how, and tool_builder_state how far it is.',
  read: source => form.text.read(source) as BuilderDocument,
  write: (doc, was) => form.text.write(doc, was),
  describe,
  functions: withMeta(functions, {
    set_details: {
      title: 'Set the details of the tool',
      effect: { does: 'changes' },
      examples: [{ name: 'Recipe book', tool: 'recipe-book', is: 'designer', about: 'Keep recipes with their steps.' }],
    },
    set_applies: {
      title: 'Set what the tool is applied to',
      effect: { does: 'changes' },
      examples: [
        { to: 'file', file: '.recipe.yaml', adopts: true },
        { to: 'items', kinds: ['adp/structure-group'] },
      ],
    },
    set_reaches: {
      title: 'Set what the tool reaches',
      effect: { does: 'changes' },
      examples: [{ hosts: ['api.example.com'] }],
    },
    set_need: {
      title: 'Name a tool it is made with',
      effect: { does: 'changes' },
      examples: [{ tool: 'library-graph-query', range: '>=0.0.1 <1.0.0' }],
    },
    remove_need: {
      title: 'Take out a tool it is made with',
      effect: { does: 'removes' },
      examples: [{ tool: 'collaborate' }],
    },
  }),
};
