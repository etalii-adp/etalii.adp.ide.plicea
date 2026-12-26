/* What an item of the hierarchy is set to, as the agent a person set reads and changes it: how it looks, what may be
   added to it, the tools added to it, the repository a link follows, and its removal. What the hierarchy holds and what
   stands on its canvases is in hierarchy.ts. Every change is the call a person's page makes (Server.run), so it is the
   same command, kept for Undo and shown in every window. */
import { Refused } from '../../../storage/backend';
import { Solution } from '../../../storage/gen/adp/storage/v1/solution_pb';
import { iconColours, iconLibrary } from '../../../symbols';
import { SYSTEM_TYPES } from '../../../loader/system';
import { toolsAddedTo, toolsNotHere } from '../../../loader/set';
import { REPOSITORY, toolOf, type ToolAddedTo } from '../../../platform/kind';
import { catalogue } from '../../common/catalogue';
import type { Call } from '../../common/core';
import { toolsAdded, type Node } from '../nodes';
import type { Opened } from '../stores/opened';
import type { Workspace } from '../stores/shared';
import type { AgentTool, AgentToolAnswer } from './function';

/* how many icons find_icons answers at most */
const MOST_ICONS = 40;
const ITEM = { type: 'string', description: 'The id of the item, as list_items gives it.' } as const;
const NAMES = (description: string) =>
  ({ type: 'array', items: { type: 'string' }, minItems: 1, description }) as const;

type Args = Readonly<Record<string, unknown>>;

const words = (args: Args, name: string): string => {
  const value = args[name];
  if (typeof value === 'string' && value.trim()) {
    return value.trim();
  }
  throw new Refused('invalid', `"${name}" is a text that is not empty.`);
};
/* a text that may be empty, which says something then; nothing where it was not given */
const maybeEmpty = (args: Args, name: string): string | undefined => {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new Refused('invalid', `"${name}" is a text.`);
  }
  return value.trim();
};
const list = (args: Args, name: string): string[] => {
  const value = args[name] ?? [];
  if (!Array.isArray(value) || !value.every((one): one is string => typeof one === 'string' && !!one.trim())) {
    throw new Refused('invalid', `"${name}" is a list of texts that are not empty.`);
  }
  return value.map(one => one.trim());
};
const quoted = (names: readonly string[]): string => names.join(', ') || 'none';

/* the icons whose name, label or keywords hold every word asked for */
function iconsFor(query: string): string[] {
  const asked = query.toLowerCase().split(/\s+/).filter(Boolean);
  return iconLibrary().groups.flatMap(([category, icons]) =>
    icons
      .filter(({ name, label, keywords }) => {
        const said = `${name} ${label} ${keywords} ${category}`.toLowerCase();
        return asked.every(word => said.includes(word));
      })
      .map(({ name, label }) => `- ${name} (${label}, ${category})`),
  );
}

/** The functions of what an item is set to, for the person whose call asked. */
export function itemTools(workspace: Workspace, opened: Opened, nextCall: () => Call): AgentTool[] {
  const { disk } = opened;
  const { server } = workspace;
  const projectId = disk.id;

  const nodeOf = async (args: Args, name = 'item'): Promise<Node> => {
    const id = words(args, name);
    const node = disk.node(id) ?? (await disk.levelsRead(), disk.node(id));
    if (!node) {
      throw new Refused('gone', `No item has the id "${id}". list_items gives the ids.`);
    }
    return node;
  };
  const linkOf = async (args: Args): Promise<Node> => {
    const node = await nodeOf(args);
    if (!disk.isLink(node)) {
      throw new Refused('invalid', `"${node.found.name}" is not a linked repository.`);
    }
    return node;
  };
  /* the kinds a person chooses from for what a level accepts, in the order they are listed in */
  const choosable = () => catalogue().kinds.filter(kind => !SYSTEM_TYPES.has(toolOf(kind.type)));
  /* the kinds a level accepts now, those that are a rule of the system included, as a group in a group */
  const accepted = (level: Node) => {
    const types = new Set(disk.takes(level).map(toolOf));
    return catalogue().kinds.filter(kind => types.has(toolOf(kind.type)));
  };
  /* the tools a person can add to an item, by their types, with what each is called */
  const addable = (node: Node): Array<[string, ToolAddedTo]> => {
    const type = toolOf(disk.kind(node)?.type ?? '');
    return Object.entries(toolsAddedTo())
      .filter(
        ([tool, { kinds }]) =>
          !toolsNotHere().includes(tool) &&
          (kinds.includes(type) || (kinds.includes(REPOSITORY) && (!node.parent || disk.isLink(node)))),
      )
      .map(([tool, said]) => [`adp/${tool}`, said]);
  };
  const labelled = (type: string): string => toolsAddedTo()[type.replace(/^adp\//, '')]?.label ?? type;
  const toolNamed = (node: Node, asked: string, among: ReadonlyArray<readonly [string, string]>): string => {
    const found = among.find(([type, label]) => type === asked || label.toLowerCase() === asked.toLowerCase());
    if (!found) {
      throw new Refused(
        'invalid',
        `"${asked}" is none of the tools of "${node.found.name}" this can be done with: ${quoted(among.map(([, label]) => label))}.`,
      );
    }
    return found[0];
  };

  const readItem: AgentTool = {
    name: 'read_item',
    title: 'Read what an item is set to',
    effect: { does: 'reads' },
    description:
      'Reads what an item of the hierarchy is set to, whatever its kind: its icon and colour where it has its own, the kinds that can be added to it, the tools added to it and those that can be, the repository a link follows, and the settings its kind keeps for a file. What it holds as a document is read by the functions of its kind.',
    parameters: { type: 'object', properties: { item: ITEM }, required: ['item'] },
    run: async args => {
      const node = await nodeOf(args);
      const kind = disk.kind(node);
      const lines = [
        `"${node.found.name}", a ${kind?.label ?? (node.found.folder ? 'folder' : 'file')}, id ${node.id}`,
      ];
      const led = node.linked?.settings;
      lines.push(`Icon: ${node.found.icon ?? led?.icon ?? 'that of its kind'}`);
      lines.push(`Colour: ${node.found.colour ?? led?.colour ?? 'that of its kind'}`);
      if (disk.isLevel(node)) {
        lines.push(`Kinds that can be added to it: ${quoted(accepted(node).map(one => one.name))}`);
      }
      const [has, can] = [toolsAdded(node), addable(node)];
      if (has.length || can.length) {
        lines.push(`Tools added to it: ${quoted(has.map(labelled))}`);
        const left = can.filter(([type]) => !has.includes(type));
        lines.push(`Tools that can be added to it: ${quoted(left.map(([, { label }]) => label))}`);
      }
      const link = disk.isLink(node) ? node.found.own?.link : undefined;
      if (link) {
        const { repository, ref, root } = link;
        lines.push(`Links ${repository} at ${ref ?? 'its own branch'}${root ? `, folder ${root}` : ''}`);
      }
      for (const { key, title, choices } of kind?.entryKeys ?? []) {
        const value = node.found.keys?.[key];
        lines.push(
          `Setting ${key} (${title}): ${value ?? 'not set'}${choices.length ? `; one of ${choices.join(', ')}` : ''}`,
        );
      }
      return { said: lines.join('\n'), step: `Read the settings of ${node.found.name}` };
    },
  };

  const removeItem: AgentTool = {
    name: 'remove_item',
    title: 'Delete an item of the hierarchy',
    effect: { does: 'removes' },
    description:
      'Deletes an item of the hierarchy with everything under it, its files on disk included, as the Explorer’s Delete does; the person can undo it. Of a linked repository only the link goes. Only delete what the person asked to be deleted.',
    parameters: { type: 'object', properties: { item: ITEM }, required: ['item'] },
    run: async args => {
      const node = await nodeOf(args);
      const { parent, found } = node;
      const { message } = await server.run(Solution.method.delete, { projectId, itemId: node.id }, nextCall());
      return { said: `${message}.`, changed: parent ? [parent.id] : [], step: `Deleted ${found.name}` };
    },
  };

  const findIcons: AgentTool = {
    name: 'find_icons',
    title: 'Find icons',
    effect: { does: 'reads' },
    description: 'Finds the icons an item can have by what they show, for set_item_look, which takes one by its name.',
    parameters: {
      type: 'object',
      properties: { query: { type: 'string', description: 'What it shows, in English words, as "wind turbine".' } },
      required: ['query'],
    },
    run: args => {
      const query = words(args, 'query');
      const found = iconsFor(query);
      const more = found.length > MOST_ICONS ? `\n… and ${found.length - MOST_ICONS} more: ask with more words.` : '';
      return Promise.resolve({
        said: found.length
          ? found.slice(0, MOST_ICONS).join('\n') + more
          : `No icon shows "${query}". Try one other word.`,
        step: `Looked for icons of ${query}`,
      });
    },
  };

  const setLook: AgentTool = {
    name: 'set_item_look',
    title: 'Set the icon and colour of an item',
    effect: { does: 'changes' },
    description:
      'Gives an item of the hierarchy an icon of its own, a colour its icon is drawn in, or both. An empty text gives it that of its kind again. What is left out stays.',
    parameters: {
      type: 'object',
      properties: {
        item: ITEM,
        icon: { type: 'string', description: 'The name of an icon, as find_icons gives it.' },
        colour: { type: 'string', enum: ['', ...iconColours()], description: 'The colour of its icon.' },
      },
      required: ['item'],
    },
    run: async args => {
      const node = await nodeOf(args);
      const [icon, colour] = [maybeEmpty(args, 'icon'), maybeEmpty(args, 'colour')];
      if (icon === undefined && colour === undefined) {
        throw new Refused('invalid', 'Give an "icon", a "colour" or both.');
      }
      if (icon && !iconLibrary().groups.some(([, icons]) => icons.some(one => one.name === icon))) {
        throw new Refused('invalid', `No icon is called "${icon}". find_icons gives the names.`);
      }
      if (colour && !iconColours().includes(colour)) {
        throw new Refused('invalid', `An icon cannot be ${colour}. It is one of ${iconColours().join(', ')}.`);
      }
      const said: string[] = [];
      if (icon !== undefined) {
        await server.run(Solution.method.setIcon, { projectId, itemId: node.id, icon }, nextCall());
        said.push(icon ? `the icon ${icon}` : 'the icon of its kind');
      }
      if (colour !== undefined) {
        await server.run(Solution.method.setColour, { projectId, itemId: node.id, colour }, nextCall());
        said.push(colour ? `the colour ${colour}` : 'the colour of its kind');
      }
      return {
        said: `"${node.found.name}" has ${said.join(' and ')} now.`,
        changed: [node.id],
        step: `Changed the look of ${node.found.name}`,
      };
    },
  };

  const setAccepted: AgentTool = {
    name: 'set_accepted_kinds',
    title: 'Choose what can be added to a level',
    effect: { does: 'changes' },
    description:
      'Chooses which kinds of item can be added to the project, an area or a group, as the Explorer’s list of accepted tools does: kinds to accept beside those it accepts, kinds it no longer accepts, or both. What it holds already stays.',
    parameters: {
      type: 'object',
      properties: {
        item: { type: 'string', description: 'The id of the project, area or group, as list_items gives it.' },
        accept: NAMES('The kinds to accept as well, each by its name or its label.'),
        refuse: NAMES('The kinds to accept no longer, each by its name or its label.'),
      },
      required: ['item'],
    },
    run: async args => {
      const level = await nodeOf(args);
      if (!disk.isLevel(level)) {
        throw new Refused('invalid', `Nothing can be added to "${level.found.name}".`);
      }
      const kindNamed = (asked: string): string => {
        const kind = choosable().find(one => one.name === asked || one.label.toLowerCase() === asked.toLowerCase());
        if (!kind) {
          throw new Refused(
            'invalid',
            `There is no kind "${asked}" to choose. The kinds are: ${quoted(choosable().map(one => one.name))}.`,
          );
        }
        return kind.name;
      };
      const [accept, refuse] = [list(args, 'accept').map(kindNamed), list(args, 'refuse').map(kindNamed)];
      if (!accept.length && !refuse.length) {
        throw new Refused('invalid', 'Name the kinds to "accept", to "refuse" or both.');
      }
      const next = new Set([...accepted(level).map(one => one.name), ...accept]);
      refuse.forEach(name => next.delete(name));
      const accepts = choosable().flatMap(({ name }) => (next.has(name) ? [name] : []));
      await server.run(Solution.method.setAccepts, { projectId, itemId: level.id, accepts }, nextCall());
      return {
        said: `"${level.found.name}" accepts now: ${quoted(accepted(level).map(one => one.name))}.`,
        changed: [level.id],
        step: `Changed what ${level.found.name} accepts`,
      };
    },
  };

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
      'Has a linked repository follow another branch or tag. An empty text is that of the repository itself.',
    parameters: {
      type: 'object',
      properties: { item: ITEM, ref: { type: 'string', description: 'The branch or the tag.' } },
      required: ['item', 'ref'],
    },
    run: async args => {
      const node = await linkOf(args);
      const ref = maybeEmpty(args, 'ref');
      if (ref === undefined) {
        throw new Refused('invalid', '"ref" is the name of a branch or a tag, or an empty text.');
      }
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
      'Changes a setting the project keeps beside a file, as the version of its format it is read as. read_item gives the settings an item has and their values. An empty value takes the setting out.',
    parameters: {
      type: 'object',
      properties: {
        item: ITEM,
        key: { type: 'string', description: 'The setting, as read_item names it.' },
        value: { type: 'string', description: 'Its value, or an empty text.' },
      },
      required: ['item', 'key', 'value'],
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

  return [
    readItem,
    removeItem,
    findIcons,
    setLook,
    setAccepted,
    addTool,
    removeTool,
    linkRepository,
    setLinkRef,
    updateLink,
    setSetting,
  ];
}

/** What the agent is told of what an item is set to. */
export const ITEMS_ABOUT =
  'read_item reads what any item is set to: its icon and colour, what can be added to it, the tools added to it and the repository a link follows. set_item_look, set_accepted_kinds, add_tool, remove_tool, link_repository, set_link_ref and set_file_setting change that, and remove_item deletes an item with everything under it.';
