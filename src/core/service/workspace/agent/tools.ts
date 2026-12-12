/* The functions of Plicea that the agent a person set may call (an experiment beyond etalii.adp spec 115, which
   offered none): finding the documents of a project whose tools offer the agent something, reading one, and the
   functions each such tool declares in its service/service.ts (src/tools/_service/agent.ts). A function that changes a
   document is one command of the person who asked, named "Agent: ..." in History, so that Undo takes it back and every
   canvas that shows it follows. The same functions go to a model through its API (model.ts) and to a coding agent
   through MCP (mcp.ts). */
import type {
  AgentEffect,
  AgentEffectKind,
  AgentForm,
  AgentFunctionMeta,
  AgentItems,
  AgentParameter,
  AgentParameters,
} from '../../../../tools/_service/agent';
import { agentFormOf, agentForms } from '../../../../tools/_service/agents';
import { Refused } from '../../../storage/backend';
import type { Call } from '../../common/core';
import type { Node } from '../nodes';
import { changeForAgent, documentForAgent } from '../stores/content';
import type { Opened } from '../stores/opened';
import type { Workspace } from '../stores/shared';
import { DOWNLOAD_CHECK_SAID, downloadCheckTool } from './downloads';
import { HIERARCHY_ABOUT, hierarchyTools } from './hierarchy';

/** A function as an agent is offered it. */
export interface AgentTool {
  readonly name: string;
  readonly description: string;
  readonly parameters: AgentParameters;
  /* what a person reads it as, and what calling it does (src/tools/_service/agent.ts, AgentFunctionMeta): MCP's title
     and tool annotations are made of them, and the description an agent is offered says the effect in a sentence */
  readonly title?: string;
  readonly effect?: AgentEffect;
  /* the name of the tool whose function it is, as its functions' names begin with it; none for Plicea's own */
  readonly family?: string;
  /* a function of a tool other than the one of the document in focus, which a model may be left to find with tool
     search rather than be shown (model.ts, defersTools); MCP lists every function as it is */
  readonly deferrable?: boolean;
  /* runs it, and answers in words; a mistake is answered as words too, and marked so */
  readonly run: (args: Readonly<Record<string, unknown>>) => Promise<AgentToolAnswer>;
}
export interface AgentToolAnswer {
  readonly said: string;
  readonly failed?: boolean;
  /* the items it changed */
  readonly changed?: readonly string[];
  /* what it did, in a few words, as the answer's steps list it */
  readonly step?: string;
}

/** The functions an agent is offered in a project, for the person who asks, and what it is told of them. */
export interface AgentTools {
  readonly tools: readonly AgentTool[];
  /* what the agent is told of the tools and of the item the person has open, beside what Plicea tells it */
  readonly context: string;
  run(name: string, args: Readonly<Record<string, unknown>>): Promise<AgentToolAnswer>;
}

const ITEM = {
  type: 'string',
  description:
    'The id of the document, as list_items or list_documents gives it. Every call that reads or changes a document needs it.',
} as const;
const MOST_LISTED = 200;
/* how much of a document no tool reads for the agent it is given as text */
const MOST_TEXT = 40000;

/* whether a value is of the kind a parameter takes */
function fits(parameter: AgentParameter, value: unknown): boolean {
  switch (parameter.type) {
    case 'string':
      return typeof value === 'string' && (!parameter.enum || parameter.enum.includes(value));
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'integer':
      return typeof value === 'number' && Number.isInteger(value);
    case 'boolean':
      return typeof value === 'boolean';
    case 'array':
      return Array.isArray(value) && value.every(one => fitsEntry(parameter.items, one));
  }
}
/* an entry of a list: a text, a number, a list (of texts, which the function checks) or an object (whose members the
   function checks, so that it refuses one entry and takes the others) */
function fitsEntry(items: AgentItems | undefined, one: unknown): boolean {
  switch (items?.type ?? 'string') {
    case 'number':
      return typeof one === 'number' && Number.isFinite(one);
    case 'array':
      return Array.isArray(one);
    case 'object':
      return typeof one === 'object' && one !== null && !Array.isArray(one);
    default:
      return typeof one === 'string';
  }
}
const ENTRIES: Record<AgentItems['type'], string> = {
  string: 'texts',
  number: 'numbers',
  array: 'lists of texts',
  object: 'objects',
};
const kindText = (parameter: AgentParameter): string =>
  parameter.enum
    ? `one of ${parameter.enum.map(one => JSON.stringify(one)).join(', ')}`
    : parameter.type === 'array'
      ? `a list of ${ENTRIES[parameter.items?.type ?? 'string']}`
      : `a ${parameter.type}`;

/** What is wrong with what a function was given, held to its parameters: a parameter it needs that is missing or
    empty, one it does not take, or a value of another kind; nothing where it is whole. Every function is held to
    this before it runs, whoever calls it: a model through its API, or a coding agent through MCP or ACP. */
export function wrongArgs(parameters: AgentParameters, args: Readonly<Record<string, unknown>>): string | undefined {
  const missing = (parameters.required ?? []).filter(name => {
    const value = args[name];
    return value === undefined || value === null || (typeof value === 'string' && !value.trim());
  });
  const unknown = Object.keys(args).filter(name => !(name in parameters.properties));
  const wrong = Object.entries(parameters.properties).filter(
    ([name, parameter]) =>
      args[name] !== undefined && args[name] !== null && !missing.includes(name) && !fits(parameter, args[name]),
  );
  const said = [
    ...missing.map(name => `"${name}" is missing: ${parameters.properties[name]?.description ?? ''}`.trim()),
    ...wrong.map(([name, parameter]) => `"${name}" must be ${kindText(parameter)}, not ${JSON.stringify(args[name])}`),
    ...(unknown.length
      ? [
          `it takes no ${unknown.map(name => `"${name}"`).join(', ')}; it takes ${Object.keys(parameters.properties)
            .map(name => `"${name}"`)
            .join(', ')}`,
        ]
      : []),
  ];
  return said.length ? said.join('; ') : undefined;
}

/* what calling a function does, in a sentence of its description */
const EFFECT_SAID: Record<AgentEffectKind, string> = {
  reads: 'It only reads: it changes nothing.',
  adds: 'It adds, and takes nothing away.',
  changes: 'It changes what is there.',
  removes: 'It takes away or writes over what is there: call it only where that is what was asked.',
};

/** The description an agent is offered of a function: what it does, when to use it, what calling it does, and
    examples of its arguments (besides "item" where every function of a document takes it). */
export function toldOf(
  description: string,
  meta: Partial<Pick<AgentFunctionMeta, 'when' | 'effect' | 'examples'>>,
  besidesItem = false,
): string {
  const examples = meta.examples?.length
    ? `Examples of its arguments${besidesItem ? ', besides item' : ''}: ${meta.examples.map(one => JSON.stringify(one)).join('; ')}.`
    : '';
  return [description, meta.when ?? '', meta.effect ? EFFECT_SAID[meta.effect.does] : '', examples]
    .filter(Boolean)
    .join(' ');
}

/** MCP's tool annotations of what calling a function does: whether it only reads, whether it may take away or write
    over what is there, whether calling it again with the same arguments does nothing more, and that it reaches nothing
    beyond the project. */
export function annotationsOf(effect: AgentEffect): {
  readOnlyHint: boolean;
  destructiveHint: boolean;
  idempotentHint: boolean;
  openWorldHint: boolean;
} {
  return {
    readOnlyHint: effect.does === 'reads',
    destructiveHint: effect.does === 'removes',
    idempotentHint: effect.repeatable ?? effect.does !== 'adds',
    openWorldHint: false,
  };
}

const kindOf = (opened: Opened, node: Node): string => opened.disk.kind(node)?.type ?? '';
const formOf = (opened: Opened, node: Node): AgentForm<unknown> | undefined => agentFormOf(kindOf(opened, node));
const labelOf = (opened: Opened, node: Node): string => opened.disk.kind(node)?.label ?? 'document';

/** The functions of a project, for the person whose call asked: the call each change is a command of. */
export async function agentTools(
  workspace: Workspace,
  opened: Opened,
  call: Call,
  aboutId: string,
  /* what of that item was picked in its tool, as the Properties name it, or '' */
  part = '',
  /* whether the model may read the web with Anthropic's web fetch (Settings › Agent › Web fetch): it is then offered
     the check of a download (downloads.ts), which it must call for each one */
  webFetch = false,
): Promise<AgentTools> {
  const forms = agentForms().map(([, form]) => form);
  let calls = 0;
  /* each change is a command of its own, by a call of its own, so that History tells them apart */
  const nextCall = (): Call => ({ ...call, id: `${call.id}.agent${++calls}` });

  const documentOf = async (itemId: string): Promise<{ node: Node; form: AgentForm<unknown> }> => {
    const node = opened.disk.node(itemId) ?? (await opened.disk.levelsRead(), opened.disk.node(itemId));
    if (!node) throw new Refused('gone', `No document has the id "${itemId}". list_documents gives the ids.`);
    const form = formOf(opened, node);
    if (!form)
      throw new Refused(
        'invalid',
        `"${node.found.name}" is a ${labelOf(opened, node)}, which you cannot read or change yet.`,
      );
    return { node, form };
  };

  const listDocuments: AgentTool = {
    name: 'list_documents',
    title: 'List the documents the agent can read and change',
    effect: { does: 'reads' },
    description: `Lists the documents of the project that you can read and change: ${forms.map(form => form.name.replace(/_/g, ' ')).join(', ')}.`,
    parameters: { type: 'object', properties: {} },
    run: async () => {
      await opened.disk.whole();
      const found = opened.disk
        .all()
        .filter(node => !!formOf(opened, node))
        .slice(0, MOST_LISTED)
        .map(node => `- "${node.found.name}", a ${labelOf(opened, node)}, id ${node.id}, at ${node.path}`);
      return {
        said: found.length ? found.join('\n') : 'The project has no document you can read or change yet.',
        step: 'Listed the documents',
      };
    },
  };
  const readDocument: AgentTool = {
    name: 'read_document',
    title: 'Read a document',
    effect: { does: 'reads' },
    description:
      'Reads a document: what it holds, and what is wrong with it. A document whose tool gives you no functions is read as its text.',
    parameters: { type: 'object', properties: { item: ITEM }, required: ['item'] },
    run: async args => {
      const itemId = String(args.item ?? '');
      const node = opened.disk.node(itemId) ?? (await opened.disk.levelsRead(), opened.disk.node(itemId));
      if (!node) throw new Refused('gone', `No document has the id "${itemId}". list_items gives the ids.`);
      if (opened.disk.isLevel(node) && !formOf(opened, node))
        throw new Refused(
          'invalid',
          `"${node.found.name}" is a ${labelOf(opened, node)}: read_canvas reads it, and list_items lists what it holds.`,
        );
      const form = formOf(opened, node);
      const { text, editable } = await documentForAgent(opened, node.id);
      const can = editable ? '' : ' that cannot be changed here';
      /* a document no tool reads for the agent is given as its text */
      const read = form
        ? form.describe(form.read(text))
        : text.length > MOST_TEXT
          ? `${text.slice(0, MOST_TEXT)}\n\n… and ${text.length - MOST_TEXT} characters more.`
          : text;
      return {
        said: `"${node.found.name}", a ${labelOf(opened, node)}${can}${form ? '' : ', as its text'}:\n\n${read}`,
        step: `Read ${node.found.name}`,
      };
    },
  };
  /* the tool of the document in focus, whose functions are always shown; another's a model may have to look for */
  const focused = aboutId ? opened.disk.node(aboutId) : undefined;
  const focusedForm = focused && formOf(opened, focused);
  const own: AgentTool[] = forms.flatMap(form =>
    form.functions.map((one): AgentTool => ({
      name: `${form.name}_${one.name}`,
      description: one.meta ? toldOf(one.description, one.meta, true) : one.description,
      title: one.meta?.title,
      effect: one.meta?.effect,
      family: form.name,
      deferrable: form !== focusedForm,
      parameters: {
        type: 'object',
        properties: { item: ITEM, ...one.parameters.properties },
        required: ['item', ...(one.parameters.required ?? [])],
      },
      run: async args => {
        const { node, form: its } = await documentOf(String(args.item ?? ''));
        if (its !== form) throw new Refused('invalid', `"${node.found.name}" is a ${labelOf(opened, node)}.`);
        return changeForAgent(workspace, opened, nextCall(), node.id, text => {
          const done = one.run(form.read(text), args);
          return {
            text: done.document === undefined ? undefined : form.write(done.document),
            label: done.label && `Agent: ${done.label}`,
            answer: {
              said: done.said,
              changed: done.document === undefined ? [] : [node.id],
              step: done.label ? `${done.label} in ${node.found.name}` : undefined,
            } satisfies AgentToolAnswer,
          };
        });
      },
    })),
  );
  const hierarchy = hierarchyTools(workspace, opened, nextCall, node => !!formOf(opened, node));
  /* Plicea's own say what calling them does in their description, as a tool's functions do (toldOf) */
  const tools = [
    ...[...hierarchy, listDocuments, readDocument, ...(webFetch ? [downloadCheckTool()] : [])].map(
      (one): AgentTool => ({
        ...one,
        description: toldOf(one.description, { effect: one.effect }),
      }),
    ),
    ...own,
  ];

  const about = aboutId ? opened.disk.node(aboutId) : undefined;
  const aboutForm = about && formOf(opened, about);
  const context = [
    'You can read and change documents of the project with the functions you are given. Each change is one step the person can undo. Every function that reads or changes a document takes "item", the id of that document, as list_items gives it: give it in every call. When you are asked to change a document, change it with the functions rather than describing what you would do, then say what you changed. A large change can take many calls: make them in turns of a few calls each, until it is done.',
    HIERARCHY_ABOUT,
    webFetch ? DOWNLOAD_CHECK_SAID : '',
    ...forms.map(form => form.about),
    about
      ? aboutForm
        ? `The person has "${about.found.name}" open, a ${labelOf(opened, about)} with the id ${about.id}: "this diagram" or "it" most likely means that one. Read it before you talk about it or change it. The functions that change it begin with ${aboutForm.name}_.`
        : opened.disk.isLevel(about)
          ? `The person has "${about.found.name}" open, a ${labelOf(opened, about)} with the id ${about.id}: "this canvas", "here" or "it" most likely means that one. read_canvas reads it.`
          : `The person has "${about.found.name}" open, a ${labelOf(opened, about)} with the id ${about.id}, which you can read as its text.`
      : '',
    about && part
      ? `Within it, the person picked ${part}: "this" or "it" most likely means that part rather than the whole.`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  return {
    tools,
    context,
    run: async (name, args) => {
      const tool = tools.find(one => one.name === name);
      if (!tool) return { said: `There is no function called ${name}.`, failed: true };
      const wrong = wrongArgs(tool.parameters, args);
      if (wrong)
        return { said: `${name} was not run: ${wrong}. Call it again with every argument it needs.`, failed: true };
      try {
        return await tool.run(args);
      } catch (error) {
        return { said: error instanceof Error ? error.message : String(error), failed: true };
      }
    },
  };
}
