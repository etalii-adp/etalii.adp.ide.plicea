/* Linked items, as the agent a person set reads and makes them: the items of every document whose tool lets them be
   linked, with how many documents hold each id, and a link of items of several documents under one id and one name.
   A link is the call a person's Link dialog makes (Server.run), so it is the same command, kept for Undo and shown in
   every window. */
import { Refused } from '../../../storage/backend';
import { Content } from '../../../storage/gen/adp/storage/v1/content_pb';
import type { Call } from '../../common/core';
import type { Workspace } from '../stores/shared';
import type { AgentTool } from './function';

/* how many items find_items answers at most */
const MOST_ITEMS = 200;

const text = (args: Readonly<Record<string, unknown>>, name: string): string | undefined =>
  typeof args[name] === 'string' && (args[name] as string).trim() ? (args[name] as string).trim() : undefined;

/** The functions of linked items, for the person whose call asked. */
export function linkTools(workspace: Workspace, projectId: string, nextCall: () => Call): AgentTool[] {
  const { server } = workspace;

  const findItems: AgentTool = {
    name: 'find_items',
    title: 'Find items that can be linked',
    effect: { does: 'reads' },
    description:
      'Lists the items of the documents whose items can be linked (the nodes of mind maps, the variables and loops of causal loop diagrams, and the like), each with its document, its key and whether it is linked already, that is, whether its id is held in more than one document. Every document is listed as an item of its own too, with the key @, so an item can be linked with a whole document. Give "name" to list only the items whose name holds it.',
    parameters: {
      type: 'object',
      properties: { name: { type: 'string', description: 'A part of the names of the items to list.' } },
    },
    run: async args => {
      const named = text(args, 'name')?.toLowerCase();
      const { documents } = await server.run(Content.method.readLinkables, { projectId }, nextCall());
      const lines: string[] = [];
      let left = MOST_ITEMS;
      for (const document of documents) {
        const items = document.items.filter(item => !named || item.name.toLowerCase().includes(named));
        if (!items.length) {
          continue;
        }
        lines.push(`${[...document.path, document.name].join(' / ')} (document ${document.itemId}, ${document.kind}):`);
        for (const item of items.slice(0, Math.max(0, left))) {
          lines.push(
            `- "${item.name}"${item.what ? ` (${item.what})` : ''} key ${item.key}${item.uses > 1 ? `, linked in ${item.uses} documents` : ''}${item.path.length ? `, under ${item.path.join(' / ')}` : ''}`,
          );
        }
        left -= items.length;
      }
      if (left < 0) {
        lines.push(`${-left} more items are not listed: give a name to narrow them.`);
      }
      return {
        said: lines.join('\n') || 'No item can be linked.',
        step: named ? `Found items "${named}"` : 'Found items',
      };
    },
  };

  const linkItems: AgentTool = {
    name: 'link_items',
    title: 'Link items of several documents',
    effect: { does: 'changes', repeatable: true },
    description:
      'Links items of different documents, as find_items lists them, into one item: they take one id and one name, and a later change of the name in one document reaches the others. Where an item is linked already, its id is kept and its other links join too. An item is never linked with another item of its own document, and with at most one item of each other document. A document itself (key @) keeps its own id, which the items linked with it take, and takes their name as they take its; two documents are never linked.',
    parameters: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          description: 'The items to link, each of another document.',
          minItems: 2,
          items: {
            type: 'object',
            properties: {
              document: { type: 'string', description: 'The id of its document, as find_items gives it.' },
              key: { type: 'string', description: 'Its key, as find_items gives it.' },
            },
            required: ['document', 'key'],
          },
        },
        name: { type: 'string', description: 'The name the linked item takes in every document.', minLength: 1 },
      },
      required: ['items', 'name'],
    },
    run: async args => {
      const items = (args.items as ReadonlyArray<{ document: string; key: string }>).map(one => ({
        itemId: one.document,
        key: one.key,
      }));
      const name = text(args, 'name');
      if (!name) {
        throw new Refused('invalid', '"name" is a text that is not empty.');
      }
      const done = await server.run(Content.method.link, { projectId, items, name, target: 0 }, nextCall());
      return {
        said: `${done.message} The id is ${done.id}.`,
        changed: [...new Set(items.map(one => one.itemId))],
        step: `Linked ${name}`,
      };
    },
  };

  const unlinkItems: AgentTool = {
    name: 'unlink_items',
    title: 'Unlink items of several documents',
    effect: { does: 'changes', repeatable: true },
    description:
      'Breaks items out of the item they are linked into, as find_items lists them: the items given, all linked with each other and each of another document, take one new id together and are no longer linked with the documents that are not given, which stay linked with each other. Names stay as they are. Give one item to take it alone out of its links. At least one document has to keep the id.',
    parameters: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          description: 'The items that leave, each of another document; they stay linked with each other.',
          minItems: 1,
          items: {
            type: 'object',
            properties: {
              document: { type: 'string', description: 'The id of its document, as find_items gives it.' },
              key: { type: 'string', description: 'Its key, as find_items gives it.' },
            },
            required: ['document', 'key'],
          },
        },
      },
      required: ['items'],
    },
    run: async args => {
      const items = (args.items as ReadonlyArray<{ document: string; key: string }>).map(one => ({
        itemId: one.document,
        key: one.key,
      }));
      const done = await server.run(Content.method.unlink, { projectId, items }, nextCall());
      return {
        said: `${done.message} Their new id is ${done.id}.`,
        changed: [...new Set(items.map(one => one.itemId))],
        step: 'Unlinked items',
      };
    },
  };

  return [findItems, linkItems, unlinkItems];
}

/** What the agent is told of linked items, beside what Plicea tells it. */
export const LINKS_ABOUT =
  'Items of different documents can be linked into one item, which keeps one id and one name in all of them: find_items lists the items that can be linked, documents included, link_items links them and unlink_items breaks a link. An item is linked with at most one item of each document, never with another of its own.';
