/* The functions of the agent, gathered of the tools and of Plicea, each checked before it is carried out. */
import type { AgentEffect, AgentEffectKind, AgentForm, AgentFunctionMeta } from '../../../../platform/service/agent';
import type { Opened } from '../../stores/opened';
import type { Node } from '../../nodes';
import { agentFormOf, agentForms } from '../../../../loader/service/agents';
import { type Workspace, accountOf } from '../../stores/shared';
import type { Call } from '../../../calls/core';
import { type AgentTools, ITEM, MOST_LISTED, MOST_TEXT, folderOf, wrongArgs } from '../tools';
import { Refused } from '../../../../storage/backend';
import { changeForAgent, documentForAgent } from '../../stores/content/change-for-agent';
import { keptNameRefused } from '../../../../platform/service/tool-call';
import { readKept } from '../../system';
import { join } from 'node:path';
import type { AgentTool, AgentToolAnswer } from '../function';
import { asText } from '../../../../platform/texts/as-text';
import { stillRead } from './still-read';
import { documentFunctionFaults, schemaFaults } from '../schemas';
import { bytesBeside, filesBeside } from '../../stores/content';
import { workersFor } from '../../tools/tool-workers';
import { callTools } from '../calls';
import { toolServiceHost } from '../../tools/tool-host';
import { toolOf } from '../../../../platform/kind';
import { hierarchyTools } from '../hierarchy/hierarchy-tools';
import { ITEMS_ABOUT, itemTools } from '../items';
import { TEXTS_ABOUT, textTools } from '../texts';
import { LINKS_ABOUT, linkTools } from '../links';
import { namedFunctionTools } from '../../tools/tool-functions';
import { DOWNLOAD_CHECK_SAID, downloadCheckTool } from '../downloads';
import { HIERARCHY_ABOUT } from '../hierarchy';
import type { Conversation } from '../../../../storage/gen/adp/storage/v1/agent_pb';
import { stated } from '../../../../platform/fields';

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
  /* the items at hand beside it: those added to the conversation or changed in it (atHandIn) */
  atHand: readonly string[] = [],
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
  /* the tools of the document in focus and of those at hand, whose functions are always shown; another's a model may
     have to look for */
  const near = [aboutId, ...atHand].flatMap(id => opened.disk.node(id) ?? []);
  const nearForms = new Set(near.map(node => formOf(opened, node)));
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
        deferrable: !nearForms.has(form),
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
              text:
                done.document === undefined ? undefined : stillRead(form, kind, text, form.write(done.document, text)),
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
    near.map(node => toolOf(kindOf(opened, node))),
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
      description: toldOf(one.description, stated({ effect: one.effect })),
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
        /* a guide or a model may leave out the tool a function's name begins with */
        const meant = tools.filter(one => one.name.endsWith(`_${name}`)).map(one => one.name);
        return {
          said: `There is no function called ${name}.${meant.length ? ` There is ${meant.slice(0, 5).join(', ')}.` : ''}`,
          failed: true,
        };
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

/** The items at hand in a conversation, by their ids: those the person added to it with @, and those that were changed in
    it, so that a question that goes on with a document finds the functions of its tool shown, whatever is in focus. */
export const atHandIn = (conversation: Conversation): string[] => [
  ...new Set(conversation.messages.flatMap(one => [...one.itemIds, ...one.mentions.map(each => each.itemId)])),
];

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
