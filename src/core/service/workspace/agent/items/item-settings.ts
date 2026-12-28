/* The agent's functions for the tools, the linked repository and the settings of an item. */
import { type Node, toolsAdded } from '../../nodes';
import { Solution } from '../../../../storage/gen/adp/storage/v1/solution_pb';
import type { AgentTool, AgentToolAnswer } from '../function';
import { ITEM, maybeEmpty, words } from './items-shared';
import type { Call } from '../../../calls/core';
import type { ItemLookFunctionsParts } from './item-looks';

/** What the rest of it takes of this. */
export interface ItemSettingFunctionsParts {
  readonly addTool: AgentTool;
  readonly removeTool: AgentTool;
  readonly linkRepository: AgentTool;
  readonly setLinkRef: AgentTool;
  readonly updateLink: AgentTool;
  readonly setSetting: AgentTool;
}

/** The agent's functions for the tools, the linked repository and the settings of an item. */
export function itemSettingFunctions(
  nextCall: () => Call,
  { server, projectId, nodeOf, toolNamed, addable, labelled, linkOf }: ItemLookFunctionsParts,
): ItemSettingFunctionsParts {
  const setTools = (node: Node, tools: readonly string[]) =>
    server.run(Solution.method.setTools, { projectId, itemId: node.id, tools: [...tools] }, nextCall());
  const TOOL = { type: 'string', description: 'What the tool is called, as read_item gives it.' } as const;
  const addTool: AgentTool = {
    name: 'add_tool',
    title: 'Add a tool to an item',
    effect: { does: 'adds', repeatable: true },
    description:
      'Adds a tool to an item, as Add Tool in its context menu does: the item then shows the views the tool adds, and the functions the tool has for it can be used on it. read_item gives the tools an item can have.',
    parameters: { type: 'object', properties: { item: ITEM, tool: TOOL }, required: ['item', 'tool'] },
    run: async args => {
      const node = await nodeOf(args);
      const has = toolsAdded(node);
      const type = toolNamed(
        node,
        words(args, 'tool'),
        addable(node).map(([tool, { label }]) => [tool, label]),
      );
      if (has.includes(type)) {
        return { said: `"${node.found.name}" has ${labelled(type)} already.` };
      }
      await setTools(node, [...has, type]);
      return {
        said: `Added ${labelled(type)} to "${node.found.name}".`,
        changed: [node.id],
        step: `Added ${labelled(type)} to ${node.found.name}`,
      };
    },
  };
  const removeTool: AgentTool = {
    name: 'remove_tool',
    title: 'Remove a tool from an item',
    effect: { does: 'removes' },
    description:
      'Takes a tool that was added to an item away again, as Remove Tool in its context menu does. The files the tool kept beside the item stay.',
    parameters: { type: 'object', properties: { item: ITEM, tool: TOOL }, required: ['item', 'tool'] },
    run: async args => {
      const node = await nodeOf(args);
      const has = toolsAdded(node);
      const type = toolNamed(
        node,
        words(args, 'tool'),
        has.map(tool => [tool, labelled(tool)]),
      );
      await setTools(
        node,
        has.filter(tool => tool !== type),
      );
      return {
        said: `Removed ${labelled(type)} from "${node.found.name}".`,
        changed: [node.id],
        step: `Removed ${labelled(type)} from ${node.found.name}`,
      };
    },
  };
  const linkRepository: AgentTool = {
    name: 'link_repository',
    title: 'Link a repository into the hierarchy',
    effect: { does: 'adds' },
    openWorld: true,
    description:
      'Links a Git repository, or a folder of one, into the project, an area or a group, as New > Link does. The repository is read before anything is written, so one that cannot be reached is refused with the reason.',
    parameters: {
      type: 'object',
      properties: {
        parent: { type: 'string', description: 'The id of the project, area or group it goes in.' },
        repository: {
          type: 'string',
          description: 'The address of the repository, or . for the repository this project is in.',
        },
        ref: { type: 'string', description: 'The branch or tag it follows; without it, that of the repository.' },
        root: { type: 'string', description: 'The folder in the repository it leads to; without it, the whole.' },
        name: { type: 'string', description: 'What it is called; without it, as what it leads to.' },
      },
      required: ['parent', 'repository'],
    },
    run: async args => {
      const parent = await nodeOf(args, 'parent');
      const { itemId, message } = await server.run(
        Solution.method.link,
        {
          projectId,
          parentId: parent.id,
          repository: words(args, 'repository'),
          ref: maybeEmpty(args, 'ref') ?? '',
          root: maybeEmpty(args, 'root') ?? '',
          name: maybeEmpty(args, 'name') ?? '',
        },
        nextCall(),
      );
      return {
        said: `${message}. Its id is ${itemId}.`,
        changed: [itemId],
        step: `Linked a repository into ${parent.found.name}`,
      } satisfies AgentToolAnswer;
    },
  };
  const setLinkRef: AgentTool = {
    name: 'set_link_ref',
    title: 'Change the branch or tag a link follows',
    effect: { does: 'changes' },
    openWorld: true,
    description:
      'Has a linked repository follow another branch or tag, or, without one, the branch of the repository itself.',
    parameters: {
      type: 'object',
      properties: { item: ITEM, ref: { type: 'string', description: 'The branch or the tag.' } },
      required: ['item'],
    },
    run: async args => {
      const node = await linkOf(args);
      const ref = maybeEmpty(args, 'ref') ?? '';
      await server.run(Solution.method.setRef, { projectId, itemId: node.id, ref }, nextCall());
      return {
        said: `"${node.found.name}" follows ${ref || 'the branch of the repository itself'} now.`,
        changed: [node.id],
        step: `Changed what ${node.found.name} follows`,
      };
    },
  };
  const updateLink: AgentTool = {
    name: 'update_link',
    title: 'Update a linked repository',
    effect: { does: 'changes', repeatable: true },
    openWorld: true,
    description:
      'Brings a linked repository to where its branch stands now, as Update Link does. No file of the project changes.',
    parameters: { type: 'object', properties: { item: ITEM }, required: ['item'] },
    run: async args => {
      const node = await linkOf(args);
      const { message } = await server.run(Solution.method.updateLink, { projectId, itemId: node.id }, nextCall());
      return { said: `${message}.`, changed: [node.id], step: `Updated ${node.found.name}` };
    },
  };
  const setSetting: AgentTool = {
    name: 'set_file_setting',
    title: 'Change a setting the project keeps for a file',
    effect: { does: 'changes' },
    description:
      'Changes a setting the project keeps beside a file, as the version of its format it is read as. read_item gives the settings an item has and their values. Without a value the setting is taken out.',
    parameters: {
      type: 'object',
      properties: {
        item: ITEM,
        key: { type: 'string', description: 'The setting, as read_item names it.' },
        value: { type: 'string', description: 'Its value.' },
      },
      required: ['item', 'key'],
    },
    run: async args => {
      const node = await nodeOf(args);
      const [key, value] = [words(args, 'key'), maybeEmpty(args, 'value') ?? ''];
      await server.run(Solution.method.setEntryKey, { projectId, itemId: node.id, key, value }, nextCall());
      return {
        said: `The ${key} of "${node.found.name}" is ${value || 'not set'} now.`,
        changed: [node.id],
        step: `Changed the ${key} of ${node.found.name}`,
      };
    },
  };
  return { addTool, removeTool, linkRepository, setLinkRef, updateLink, setSetting };
}
