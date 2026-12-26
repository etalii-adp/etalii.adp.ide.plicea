/* The functions of Plicea that the agent a person set may call (an experiment beyond etalii.adp spec 115, which
   offered none): finding the documents of a project whose tools offer the agent something, reading one, and the
   functions each such tool declares in its service/service.ts (src/core/platform/service/agent.ts). A function that changes a
   document is one command of the person who asked, named "Agent: ..." in History, so that Undo takes it back and every
   canvas that shows it follows. The same functions go to a model through its API (model.ts) and to a coding agent
   through MCP (mcp.ts). */
import { perhaps } from '../../../platform/present';
import type { Conversation } from '../../../storage/gen/adp/storage/v1/agent_pb';
import type {
  AgentEffect,
  AgentEffectKind,
  AgentForm,
  AgentFunctionMeta,
  AgentParameters,
  AgentSchema,
} from '../../../platform/service/agent';
import { agentFormOf, agentForms } from '../../../loader/service/agents';
import { Refused } from '../../../storage/backend';
import type { Call } from '../../common/core';
import type { Node } from '../nodes';
import { bytesBeside, filesBeside } from '../stores/content';
import { changeForAgent, documentForAgent } from '../stores/content/change-for-agent';
import type { Opened } from '../stores/opened';
import { accountOf, type Workspace } from '../stores/shared';
import { join } from 'node:path';
import { keptNameRefused } from '../../../platform/service/tool-call';
import { readKept } from '../system';
import { DOWNLOAD_CHECK_SAID, downloadCheckTool } from './downloads';
import { HIERARCHY_ABOUT } from './hierarchy';
import { hierarchyTools } from './hierarchy/hierarchy-tools';
import { ITEMS_ABOUT, itemTools } from './items';
import { LINKS_ABOUT, linkTools } from './links';
import { TEXTS_ABOUT, textTools } from './texts';
import { namedFunctionTools } from '../tool-functions';
import { toolServiceHost } from '../tool-host';
import { workersFor } from '../tool-workers';
import { toolOf } from '../../../platform/kind';
import { callTools } from './calls';
import type { AgentTool, AgentToolAnswer } from './function';
import { documentFunctionFaults, schemaFaults } from './schemas';
import { asText } from '../../../platform/as-text';

export type { AgentTool, AgentToolAnswer };

/** The functions an agent is offered in a project, for the person who asks, and what it is told of them. */
export interface AgentTools {
  readonly tools: readonly AgentTool[];
  /* what the agent is told of the tools and of the item the person has open, beside what Plicea tells it */
  readonly context: string;
  run: (name: string, args: Readonly<Record<string, unknown>>) => Promise<AgentToolAnswer>;
}

const ITEM = {
  type: 'string',
  description:
    'The id of the document, as list_items or list_documents gives it. Every call that reads or changes a document needs it.',
} as const;
/* the folder a file is in, from the project's root folder */
const folderOf = (path: string): string => path.split('/').slice(0, -1).join('/');
const MOST_LISTED = 200;
/* how much of a document no tool reads for the agent it is given as text */
const MOST_TEXT = 40000;

/* what kind of value a schema takes, in words: as a parameter is said to be, and as each entry of a list is */
const KIND: Record<AgentSchema['type'], [one: string, many: string]> = {
  string: ['a string', 'texts'],
  number: ['a number', 'numbers'],
  integer: ['a whole number', 'whole numbers'],
  boolean: ['true or false', 'true or false'],
  array: ['a list', 'lists'],
  object: ['an object', 'objects'],
};
const kindText = (schema: AgentSchema): string =>
  schema.enum
    ? `one of ${schema.enum.map(one => JSON.stringify(one)).join(', ')}`
    : schema.type === 'array'
      ? `a list of ${schema.items ? (schema.items.type === 'array' ? `lists of ${KIND[schema.items.items?.type ?? 'string'][1]}` : KIND[schema.items.type][1]) : 'values'}`
      : KIND[schema.type][0];
const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
/* whether a value is of the type a schema takes, before what it holds */
function ofType(schema: AgentSchema, value: unknown): boolean {
  switch (schema.type) {
    case 'string':
      return typeof value === 'string';
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'integer':
      return typeof value === 'number' && Number.isInteger(value);
    case 'boolean':
      return typeof value === 'boolean';
    case 'array':
      return Array.isArray(value);
    case 'object':
      return isRecord(value);
  }
}
const shown = (value: unknown): string => {
  const said = perhaps(JSON.stringify(value)) ?? String(value);
  return said.length > 80 ? `${said.slice(0, 77)}...` : said;
};
const quoted = (path: string): string => `"${path}"`;
/* what is missing of an object, held to the members a schema needs: one that is not there, null, or an empty text */
const missingOf = (required: readonly string[] | undefined, value: Readonly<Record<string, unknown>>): string[] =>
  (required ?? []).filter(name => {
    const one = value[name];
    return one === undefined || one === null || (typeof one === 'string' && !one.trim());
  });
/** What is wrong with a value held to its schema, at every depth: its type, its choices, the bounds of a number, of a
    text and of a list, and of an object the members it needs and those it does not take; each by its path, as
    "nodes[3].text". Nothing where it fits. */
export function faultsOf(schema: AgentSchema, value: unknown, path: string): string[] {
  if (!ofType(schema, value)) {
    return [`${quoted(path)} must be ${kindText(schema)}, not ${shown(value)}`];
  }
  if (typeof value === 'string') {
    if (schema.enum && !schema.enum.includes(value)) {
      return [`${quoted(path)} must be ${kindText(schema)}, not ${shown(value)}`];
    }
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      return [`${quoted(path)} must be ${schema.minLength} characters long at least`];
    }
    if (schema.maxLength !== undefined && value.length > schema.maxLength) {
      return [`${quoted(path)} must be ${schema.maxLength} characters long at most, not ${value.length}`];
    }
    return [];
  }
  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) {
      return [`${quoted(path)} must be ${schema.minimum} or more, not ${value}`];
    }
    if (schema.maximum !== undefined && value > schema.maximum) {
      return [`${quoted(path)} must be ${schema.maximum} or less, not ${value}`];
    }
    return [];
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      return [`${quoted(path)} must hold ${schema.minItems} at least, not ${value.length}`];
    }
    if (schema.maxItems !== undefined && value.length > schema.maxItems) {
      return [
        `${quoted(path)} must hold ${schema.maxItems} at most, not ${value.length}: give the rest in further calls`,
      ];
    }
    const items = schema.items;
    return items ? value.flatMap((one: unknown, at) => faultsOf(items, one, `${path}[${at}]`)) : [];
  }
  if (isRecord(value) && schema.properties) {
    return membersOf(schema.properties, schema.required, value, `${path}.`);
  }
  return [];
}
/* what is wrong with the members of an object: those it needs and lacks, those of the wrong kind, those it does not take */
function membersOf(
  properties: Readonly<Record<string, AgentSchema>>,
  required: readonly string[] | undefined,
  value: Readonly<Record<string, unknown>>,
  prefix: string,
): string[] {
  const missing = missingOf(required, value);
  const unknown = Object.keys(value).filter(name => !Object.hasOwn(properties, name));
  return [
    ...missing.map(name =>
      `${quoted(prefix + name)} is missing${properties[name]?.description ? `: ${properties[name].description}` : ''}`.trim(),
    ),
    ...Object.entries(properties).flatMap(([name, schema]) =>
      value[name] === undefined || value[name] === null || missing.includes(name)
        ? []
        : faultsOf(schema, value[name], prefix + name),
    ),
    ...(unknown.length
      ? [
          `${prefix ? quoted(prefix.slice(0, -1)) : 'it'} takes no ${unknown.map(name => quoted(name)).join(', ')}; it takes ${Object.keys(
            properties,
          )
            .map(name => quoted(name))
            .join(', ')}`,
        ]
      : []),
  ];
}

/* the most faults an agent is told at once: enough to put a list right, few enough to read */
const MOST_FAULTS = 20;
/** What is wrong with what a function was given, held to its parameters at every depth: a parameter it needs that is
    missing or empty, one it does not take, a value of another kind, a choice it does not offer, a number, a text or
    a list beyond its bounds, and the same of every entry of a list and every member of an object. Nothing where it is
    whole. Every function is held to this before it runs, whoever calls it: a model through its API, or a coding agent
    through MCP or ACP, so that a function is given only what its parameters say. */
export function wrongArgs(parameters: AgentParameters, args: Readonly<Record<string, unknown>>): string | undefined {
  const said = membersOf(parameters.properties, parameters.required, args, '');
  if (!said.length) {
    return undefined;
  }
  const more = said.length > MOST_FAULTS ? `; and ${said.length - MOST_FAULTS} more` : '';
  return said.slice(0, MOST_FAULTS).join('; ') + more;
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
    beyond the project, unless it does, as a query of a service on the network. */
export function annotationsOf(
  effect: AgentEffect,
  openWorld = false,
): {
  readOnlyHint: boolean;
  destructiveHint: boolean;
  idempotentHint: boolean;
  openWorldHint: boolean;
} {
  return {
    readOnlyHint: effect.does === 'reads',
    destructiveHint: effect.does === 'removes',
    idempotentHint: effect.repeatable ?? effect.does !== 'adds',
    openWorldHint: openWorld,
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
    if (!node) {
      throw new Refused('gone', `No document has the id "${itemId}". list_documents gives the ids.`);
    }
    const form = formOf(opened, node);
    if (!form) {
      throw new Refused(
        'invalid',
        `"${node.found.name}" is a ${labelOf(opened, node)}, which you cannot read or change yet.`,
      );
    }
    return { node, form };
  };

  /* what a tool's service kept for the person the agent works for, under the names a function reads */
  const keptFor = async (
    node: Node,
    form: AgentForm<unknown>,
    keeps: (document: unknown, args: Readonly<Record<string, unknown>>) => readonly string[],
    args: Readonly<Record<string, unknown>>,
  ): Promise<Record<string, string | null>> => {
    const called = kindOf(opened, node).replace(/^adp\//, '');
    const { text } = await documentForAgent(opened, node.id);
    const account = accountOf(workspace, call);
    const kept: Record<string, string | null> = {};
    for (const name of keeps(form.read(text), args)) {
      if (keptNameRefused(name) || !called) {
        continue;
      }
      kept[name] = await readKept(join(workspace.folders.data, 'tools', called, account.id, ...name.split('/')));
    }
    return kept;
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
      'Reads a document: what it holds, and what is wrong with it. A document whose tool gives you no functions is read as its text, which replace_text and write_text change.',
    parameters: { type: 'object', properties: { item: ITEM }, required: ['item'] },
    run: async args => {
      const itemId = asText(args.item);
      const node = opened.disk.node(itemId) ?? (await opened.disk.levelsRead(), opened.disk.node(itemId));
      if (!node) {
        throw new Refused('gone', `No document has the id "${itemId}". list_items gives the ids.`);
      }
      if (opened.disk.isLevel(node) && !formOf(opened, node)) {
        throw new Refused(
          'invalid',
          `"${node.found.name}" is a ${labelOf(opened, node)}: read_canvas reads its canvas, list_items lists the items it holds, and list_files its files, which read_file reads.`,
        );
      }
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
  /* a function whose parameters a model's API would refuse is left out, so that it does not stop the agent; Problems
     says which (schemas.ts, stores/status.ts) */
  const own: AgentTool[] = forms.flatMap(form =>
    form.functions
      .filter(one => !documentFunctionFaults(one.parameters).length)
      .map((one): AgentTool => ({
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
          const { node, form: its } = await documentOf(asText(args.item));
          if (its !== form) {
            throw new Refused('invalid', `"${node.found.name}" is a ${labelOf(opened, node)}.`);
          }
          const kept = one.keeps ? await keptFor(node, form, one.keeps, args) : undefined;
          const prepared = one.prepares
            ? await one.prepares(form.read((await documentForAgent(opened, node.id)).text), args, {
                bytes: path => bytesBeside(opened.disk, folderOf(node.path), path),
                under: folder => filesBeside(opened.disk, folderOf(node.path), folder),
                worker: workersFor(kindOf(opened, node).replace(/^adp\//, ''), opened.disk.id),
              })
            : undefined;
          const change = (text: string, file: string, beside?: string) => {
            const kind = opened.disk.kind(node)?.name;
            const done = one.run(form.read(text), args, {
              keys: node.found.keys,
              settings: kind ? opened.disk.toolSettingsOf(kind) : undefined,
              file,
              ...(beside === undefined ? {} : { beside }),
              ...(kept ? { kept } : {}),
              ...(prepared !== undefined ? { prepared } : {}),
            });
            return {
              text: done.document === undefined ? undefined : form.write(done.document, text),
              beside: done.beside,
              label: done.label && `Agent: ${done.label}`,
              answer: {
                said: done.said,
                ...(done.file ? { file: done.file } : {}),
                changed: done.document === undefined && done.beside === undefined ? [] : [node.id],
                step: done.label ? `${done.label} in ${node.found.name}` : undefined,
              } satisfies AgentToolAnswer,
            };
          };
          return changeForAgent(workspace, opened, nextCall(), node.id, change, form.beside);
        },
      })),
  );
  /* the calls of a tool's service the agent may make too, on an item of its kind (calls.ts) */
  const called = callTools(
    opened.disk,
    (node, kind) => toolServiceHost(workspace, accountOf(workspace, call), opened, node, kind, false, nextCall()),
    focused && toolOf(kindOf(opened, focused)),
    (description, meta) => toldOf(description, meta, true),
  );
  const hierarchy = hierarchyTools(workspace, opened, nextCall, node => !!formOf(opened, node));
  const items = itemTools(workspace, opened, nextCall);
  const texts = textTools(workspace, opened, nextCall, node => formOf(opened, node));
  const links = linkTools(workspace, opened.disk.id, nextCall);
  /* the functions of the tools without a kind, on no document, as an Overpass query (../tool-functions.ts) */
  const named = await namedFunctionTools(workspace, accountOf(workspace, call), opened);
  /* Plicea's own say what calling them does in their description, as a tool's functions do (toldOf) */
  const tools = [
    ...[
      ...hierarchy,
      ...items,
      ...texts,
      ...links,
      listDocuments,
      readDocument,
      ...(webFetch ? [downloadCheckTool()] : []),
    ].map((one): AgentTool => ({
      ...one,
      description: toldOf(one.description, { effect: one.effect }),
    })),
    ...own,
    ...called,
    ...named.map(({ meta, ...one }): AgentTool => ({ ...one, description: toldOf(one.description, meta) })),
  ].filter(one => !schemaFaults(one.parameters).length);

  const about = aboutId ? opened.disk.node(aboutId) : undefined;
  const aboutForm = about && formOf(opened, about);
  const context = [
    'You can read and change documents of the project with the functions you are given. Each change is one step the person can undo. Every function that reads or changes a document takes "item", the id of that document, as list_items gives it: give it in every call. When you are asked to change a document, change it with the functions rather than describing what you would do, then say what you changed. A large change can take many calls: make them in turns of a few calls each, until it is done.',
    HIERARCHY_ABOUT,
    ITEMS_ABOUT,
    TEXTS_ABOUT,
    LINKS_ABOUT,
    webFetch ? DOWNLOAD_CHECK_SAID : '',
    ...forms.map(form => form.about),
    about
      ? aboutForm
        ? `The person has "${about.found.name}" open, a ${labelOf(opened, about)} with the id ${about.id}: "this diagram" or "it" most likely means that one. Read it before you talk about it or change it. The functions that change it begin with ${aboutForm.name}_.`
        : opened.disk.isLevel(about)
          ? `The person has "${about.found.name}" open, a ${labelOf(opened, about)} with the id ${about.id}: "this canvas", "here" or "it" most likely means that one. read_canvas reads it.`
          : `The person has "${about.found.name}" open, a ${labelOf(opened, about)} with the id ${about.id}, which you can read as its text with read_document, and change with replace_text and write_text.`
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
      if (!tool) {
        return { said: `There is no function called ${name}.`, failed: true };
      }
      const wrong = wrongArgs(tool.parameters, args);
      if (wrong) {
        return { said: `${name} was not run: ${wrong}. Call it again with every argument it needs.`, failed: true };
      }
      try {
        return await tool.run(args);
      } catch (error) {
        return { said: error instanceof Error ? error.message : String(error), failed: true };
      }
    },
  };
}

/** What the person added to a conversation with @, in any of its questions, for the context the agent is given: each
    document by its name and id, and each item by its name, its document and its key there. Nothing where nothing was. */
export function mentionedIn(conversation: Conversation): string {
  const seen = new Set<string>();
  const lines = conversation.messages
    .flatMap(message => message.mentions)
    .filter(one => {
      const key = `${one.itemId}\n${one.key}`;
      return !seen.has(key) && !!seen.add(key);
    })
    .map(one =>
      one.key === '@'
        ? `- the document "${one.name}" (item ${one.itemId})`
        : `- "${one.name}" in the document "${one.document}" (item ${one.itemId}), its key there ${one.key} (find_items lists it)`,
    );
  return lines.length
    ? `\n\nWith @ the person added these to the conversation: "this", "these" or a name of one most likely means them. Read them with the functions before you talk about them or change them.\n${lines.join('\n')}`
    : '';
}
