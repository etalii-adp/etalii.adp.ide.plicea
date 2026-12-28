/* The agent's functions that list the items of a project, add one and rename it. */
import type { Node } from '../../../nodes';
import { Refused } from '../../../../../storage/backend';
import { present } from '../../../../../platform/present';
import { toolsNotHere } from '../../../../../loader/set';
import { toolOf } from '../../../../../platform/kind';
import { isFlow } from '../../../../../platform/adp-file';
import type { AgentTool, AgentToolAnswer } from '../../function';
import { DEEPEST, DEPTH, ITEM, MOST_LINES, maybeWords, whole, words } from '../hierarchy-arguments';
import { Solution } from '../../../../../storage/gen/adp/storage/v1/solution_pb';
import type { Workspace } from '../../../stores/shared';
import type { Opened } from '../../../stores/opened';
import type { Call, Server } from '../../../../calls/core';
import type { DiskProject } from '../../../project';
import type { Level, Note, NoteBox, Place, ViewMode } from '../../../../../storage/gen/adp/storage/v1/levels_pb';

/** What the rest of it takes of this. */
export interface HierarchyItemFunctionsParts {
  readonly nodeOf: (id: string, what?: string) => Promise<Node>;
  readonly levelOf: (id: string) => Promise<Node>;
  readonly disk: DiskProject;
  readonly server: Server;
  readonly projectId: string;
  readonly labelOf: (node: Node) => string;
  readonly canvasOf: (level: Node) => Promise<string>;
  readonly placesOf: (level: Node) => Array<{ itemId: string; x: number; y: number }>;
  readonly settingsOf: (level: Node) =>
    | (
        | Level
        | {
            readonly $typeName?: never;
            itemId?: string;
            view?: ViewMode;
            showAll?: boolean | undefined | undefined;
            layout?: Array<Place | { readonly $typeName?: never; itemId?: string; x?: number; y?: number }>;
            ownLayout?: Array<Place | { readonly $typeName?: never; itemId?: string; x?: number; y?: number }>;
            notes?: Array<
              | Note
              | {
                  readonly $typeName?: never;
                  id?: string;
                  box?:
                    | (
                        | NoteBox
                        | { readonly $typeName?: never; x?: number; y?: number; width?: number; height?: number }
                      )
                    | undefined;
                  colour?: string;
                  text?: string;
                  author?: string;
                  addedAt?: string;
                  of?: string;
                }
            >;
          }
      )
    | undefined;
  readonly childOf: (level: Node, named: string) => Node;
  readonly listItems: AgentTool;
  readonly addItem: AgentTool;
  readonly renameItem: AgentTool;
}

/** The agent's functions that list the items of a project, add one and rename it. */
export function hierarchyItemFunctions(
  workspace: Workspace,
  opened: Opened,
  nextCall: () => Call,
  readable: (node: Node) => boolean,
): HierarchyItemFunctionsParts {
  const { disk } = opened;
  const { server } = workspace;
  const projectId = disk.id;
  const labelOf = (node: Node): string => disk.kind(node)?.label ?? (node.found.folder ? 'group' : 'file');
  const nodeOf = async (id: string, what = 'item'): Promise<Node> => {
    const node = disk.node(id) ?? (await disk.levelsRead(), disk.node(id));
    if (!node) {
      throw new Refused('gone', `No ${what} has the id "${id}". list_items gives the ids.`);
    }
    return node;
  };
  const levelOf = async (id: string): Promise<Node> => {
    const node = await nodeOf(id, 'level');
    if (!disk.isLevel(node)) {
      throw new Refused('invalid', `"${node.found.name}" is a ${labelOf(node)}, which has no canvas.`);
    }
    await disk.children(node);
    return node;
  };
  /* an item on a level's canvas, by its id or by a name no other item of it has */
  const childOf = (level: Node, named: string): Node => {
    const children = level.held?.children ?? [];
    const byId = children.find(child => child.id === named);
    if (byId) {
      return byId;
    }
    const lower = named.toLowerCase();
    const found = children.filter(child => child.found.name.toLowerCase() === lower);
    if (found.length === 1) {
      return present(found[0], 'found[0]');
    }
    if (found.length > 1) {
      throw new Refused('invalid', `${found.length} items are called "${named}": name one by its id.`);
    }
    throw new Refused(
      'invalid',
      `No item of "${level.found.name}" is called "${named}". Its items are: ${children.map(child => `"${child.found.name}"`).join(', ') || 'none yet'}.`,
    );
  };
  /* the kinds a level takes, by the names add_item knows them by, but those whose tool does not run here */
  const takenBy = (level: Node) =>
    disk
      .takes(level)
      .flatMap(type => disk.kindOfType(type) ?? [])
      .filter(kind => !toolsNotHere().includes(toolOf(kind.type).replace(/^adp\//, '')))
      .filter((kind, at, all) => all.findIndex(other => other.name === kind.name) === at);
  const settingsOf = (level: Node) => disk.levels().find(one => one.itemId === level.id);
  const placesOf = (level: Node): Array<{ itemId: string; x: number; y: number }> => {
    const settings = settingsOf(level);
    const own = settings?.ownLayout ?? [];
    return (own.length ? own : (settings?.layout ?? [])).map(place => ({
      itemId: place.itemId ?? '',
      x: place.x ?? 0,
      y: place.y ?? 0,
    }));
  };
  /** The canvas of a level in words: its items and where they stand, its arrows and its notes. */
  const canvasOf = async (level: Node): Promise<string> => {
    await disk.whole();
    const children = level.held?.children ?? [];
    const name = (id: string): string => `"${disk.node(id)?.found.name ?? id}"`;
    const places = new Map(placesOf(level).map(place => [place.itemId, place]));
    const flows = (level.held?.settings.canvas ?? []).filter(isFlow);
    const notes = settingsOf(level)?.notes ?? [];
    const lines = [`Items on the canvas (${children.length}):`];
    const shown = new Map(notes.filter(note => note.of).map(note => [note.of, note]));
    for (const child of children) {
      const place = places.get(child.id);
      const note = shown.get(child.id);
      const at = note
        ? `, shown as note ${note.id}`
        : place
          ? ` at x ${Math.round(place.x)}, y ${Math.round(place.y)}`
          : ', placed by the canvas';
      lines.push(`- "${child.found.name}", a ${labelOf(child)} (id ${child.id})${at}`);
    }
    lines.push('', `Arrows (${flows.length}):`);
    for (const flow of flows) {
      lines.push(`- ${name(flow.from)} → ${name(flow.to)}`);
    }
    lines.push('', `Notes (${notes.length}), each with its top left corner and size:`);
    for (const note of notes) {
      lines.push(
        `- note ${note.id} (${note.colour}) at x ${note.box?.x ?? 0}, y ${note.box?.y ?? 0}, ${note.box?.width ?? 0} × ${note.box?.height ?? 0}: ${note.of ? `${name(note.of)} shown as a note; its text is that document's file` : JSON.stringify(note.text ?? '')}`,
      );
    }
    const kinds = takenBy(level);
    lines.push(
      '',
      `What add_item can add to it: ${kinds.map(kind => `${kind.name} (${kind.label})`).join(', ') || 'nothing'}.`,
    );
    return lines.join('\n');
  };
  const listItems: AgentTool = {
    name: 'list_items',
    title: 'List the hierarchy of the project',
    effect: { does: 'reads' },
    description:
      'Lists the hierarchy of the project: its areas, groups, diagrams, designers, documents and files, each with its kind and id, and how many items each holds. Start here to find what the project holds.',
    parameters: {
      type: 'object',
      properties: {
        under: { type: 'string', description: 'The id of the item to list from; the whole project where none.' },
        depth: {
          type: 'integer',
          minimum: 1,
          maximum: DEEPEST,
          description: `How many levels deep to list: ${DEPTH} where none, ${DEEPEST} at most.`,
        },
      },
    },
    run: async args => {
      const start = typeof args.under === 'string' && args.under.trim() ? await nodeOf(args.under.trim()) : disk.root;
      const deepest = Math.min(DEEPEST, Math.max(1, whole(args.depth) ?? DEPTH));
      const lines: string[] = [];
      let cut = false as boolean;
      const walk = async (node: Node, depth: number): Promise<void> => {
        if (lines.length >= MOST_LINES) {
          cut = true;
          return;
        }
        const held = disk.isLevel(node) ? await disk.children(node) : [];
        const holds = held.length ? `, holds ${held.length}` : '';
        const can = readable(node) ? ', you can read and change it' : '';
        lines.push(`${'  '.repeat(depth)}- "${node.found.name}", a ${labelOf(node)}, id ${node.id}${holds}${can}`);
        if (depth < deepest) {
          for (const child of held) {
            await walk(child, depth + 1);
          }
        } else if (held.length) {
          lines.push(`${'  '.repeat(depth + 1)}- … list_items with "under": "${node.id}" lists them`);
        }
      };
      await walk(start, 0);
      if (cut) {
        lines.push(`… and more: list a part of it with "under".`);
      }
      return { said: lines.join('\n'), step: `Listed ${start.parent ? start.found.name : 'the project'}` };
    },
  };
  const addItem: AgentTool = {
    name: 'add_item',
    title: 'Add an item to the hierarchy',
    effect: { does: 'adds' },
    description:
      'Adds a new item to an area or group (or to the project itself): a diagram, a designer, a document, a group and so on, of a kind the place takes. It starts empty: the structure of its kind’s document with no items in it, not the example a person starts with. Give it a name, then fill it with its own functions.',
    parameters: {
      type: 'object',
      properties: {
        parent: ITEM('the project, area or group it goes in'),
        kind: {
          type: 'string',
          description: 'Its kind, by the name read_canvas gives for what the parent can hold.',
        },
        name: { type: 'string', description: 'What it is called.' },
      },
      required: ['parent', 'kind'],
    },
    run: async args => {
      const parent = await levelOf(words(args, 'parent'));
      const asked = words(args, 'kind');
      const kinds = takenBy(parent);
      const kind = kinds.find(one => one.name === asked || one.label.toLowerCase() === asked.toLowerCase());
      if (!kind) {
        throw new Refused(
          'invalid',
          `"${parent.found.name}" takes no ${asked}. It takes: ${kinds.map(one => one.name).join(', ') || 'nothing'}.`,
        );
      }
      const { itemId } = await server.run(
        Solution.method.add,
        { projectId, parentId: parent.id, kind: kind.name, empty: true },
        nextCall(),
      );
      const name = maybeWords(args, 'name');
      /* named for the first time: its file takes a name made from it too */
      if (name) {
        await server.run(Solution.method.rename, { projectId, itemId, name, first: true }, nextCall());
      }
      const added = await nodeOf(itemId);
      return {
        said: `Added "${added.found.name}", a ${kind.label}, to "${parent.found.name}": its id is ${itemId}.`,
        changed: [itemId],
        step: `Added ${added.found.name} to ${parent.found.name}`,
      } satisfies AgentToolAnswer;
    },
  };
  const renameItem: AgentTool = {
    name: 'rename_item',
    title: 'Rename an item of the hierarchy',
    effect: { does: 'changes' },
    description:
      'Renames an item of the hierarchy: the name the project keeps for it. Its file or folder keeps its name on disk; rename_file gives that another.',
    parameters: {
      type: 'object',
      properties: { item: ITEM('the item'), name: { type: 'string', description: 'Its new name.' } },
      required: ['item', 'name'],
    },
    run: async args => {
      const node = await nodeOf(words(args, 'item'));
      const [was, name] = [node.found.name, words(args, 'name')];
      if (!node.parent) {
        throw new Refused('invalid', 'The project itself is renamed by the person, not here.');
      }
      await server.run(Solution.method.rename, { projectId, itemId: node.id, name }, nextCall());
      return { said: `Renamed "${was}" to "${name}".`, changed: [node.id], step: `Renamed ${was}` };
    },
  };
  return {
    nodeOf,
    levelOf,
    disk,
    server,
    projectId,
    labelOf,
    canvasOf,
    placesOf,
    settingsOf,
    childOf,
    listItems,
    addItem,
    renameItem,
  };
}
