/* The agent's functions that read, remove and dress an item. */
import { type Args, ITEM, MOST_ICONS, NAMES, iconsFor, list, maybeEmpty, quoted, words } from './items-shared';
import { type Node, toolsAdded } from '../../nodes';
import { Refused } from '../../../../storage/backend';
import { catalogue } from '../../../catalogue';
import { SYSTEM_TYPES } from '../../../../loader/system';
import { REPOSITORY, type ToolAddedTo, toolOf } from '../../../../platform/kind';
import { toolsAddedTo, toolsNotHere } from '../../../../loader/set';
import type { AgentTool } from '../function';
import { Solution } from '../../../../storage/gen/adp/storage/v1/solution_pb';
import { iconColors, iconLibrary } from '../../../../platform/kind/symbols';
import type { Workspace } from '../../stores/shared';
import type { Opened } from '../../stores/opened';
import type { Call, Server } from '../../../calls/core';

/** What the rest of it takes of this. */
export interface ItemLookFunctionsParts {
  readonly server: Server;
  readonly projectId: string;
  readonly nodeOf: (args: Args, name?: string) => Promise<Node>;
  readonly toolNamed: (node: Node, asked: string, among: ReadonlyArray<readonly [string, string]>) => string;
  readonly addable: (node: Node) => Array<[string, ToolAddedTo]>;
  readonly labelled: (type: string) => string;
  readonly linkOf: (args: Args) => Promise<Node>;
  readonly readItem: AgentTool;
  readonly removeItem: AgentTool;
  readonly findIcons: AgentTool;
  readonly setLook: AgentTool;
  readonly setAccepted: AgentTool;
}

/** The agent's functions that read, remove and dress an item. */
export function itemLookFunctions(workspace: Workspace, opened: Opened, nextCall: () => Call): ItemLookFunctionsParts {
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
      'Reads what an item of the hierarchy is set to, whatever its kind: its icon and color where it has its own, the kinds that can be added to it, the tools added to it and those that can be, the repository a link follows, and the settings its kind keeps for a file. What it holds as a document is read by the functions of its kind.',
    parameters: { type: 'object', properties: { item: ITEM }, required: ['item'] },
    run: async args => {
      const node = await nodeOf(args);
      const kind = disk.kind(node);
      const lines = [
        `"${node.found.name}", a ${kind?.label ?? (node.found.folder ? 'folder' : 'file')}, id ${node.id}`,
      ];
      const led = node.linked?.settings;
      lines.push(`Icon: ${node.found.icon ?? led?.icon ?? 'that of its kind'}`);
      lines.push(`Color: ${node.found.colour ?? led?.colour ?? 'that of its kind'}`);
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
    title: 'Set the icon and color of an item',
    effect: { does: 'changes' },
    description:
      'Gives an item of the hierarchy an icon of its own, a color its icon is drawn in, or both. An empty text gives it that of its kind again. What is left out stays.',
    parameters: {
      type: 'object',
      properties: {
        item: ITEM,
        icon: { type: 'string', description: 'The name of an icon, as find_icons gives it.' },
        colour: { type: 'string', enum: ['', ...iconColors()], description: 'The color of its icon.' },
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
      if (colour && !iconColors().includes(colour)) {
        throw new Refused('invalid', `An icon cannot be ${colour}. It is one of ${iconColors().join(', ')}.`);
      }
      const said: string[] = [];
      if (icon !== undefined) {
        await server.run(Solution.method.setIcon, { projectId, itemId: node.id, icon }, nextCall());
        said.push(icon ? `the icon ${icon}` : 'the icon of its kind');
      }
      if (colour !== undefined) {
        await server.run(Solution.method.setColour, { projectId, itemId: node.id, colour }, nextCall());
        said.push(colour ? `the color ${colour}` : 'the color of its kind');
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
  return {
    server,
    projectId,
    nodeOf,
    toolNamed,
    addable,
    labelled,
    linkOf,
    readItem,
    removeItem,
    findIcons,
    setLook,
    setAccepted,
  };
}
