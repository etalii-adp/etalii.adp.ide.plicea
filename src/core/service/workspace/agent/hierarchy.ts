/* The hierarchy of a project and the canvas of its levels, as the agent a person set reads and changes them (an
   experiment beyond etalii.adp spec 115): what is where, what an item holds, and the functions that add and rename
   items and draw on the canvas of a level, the project's own, an area's or a group's: its notes, the arrows between
   its items and where its items stand. Every change is the call a person's page makes (Server.run), so it is the same
   command, kept for Undo and shown in every window, and collaboration sees it as it sees the person's own. */
import { Refused } from '../../../storage/backend';
import { Levels } from '../../../storage/gen/adp/storage/v1/levels_pb';
import { Solution } from '../../../storage/gen/adp/storage/v1/solution_pb';
import { isFlow } from '../../../platform/adp-file';
import { options } from '../../common/catalogue/kinds';
import type { Call } from '../../common/core';
import type { Node } from '../nodes';
import type { Opened } from '../stores/opened';
import type { Workspace } from '../stores/shared';
import type { AgentTool, AgentToolAnswer } from './function';
import { present } from '../../../platform/present';
import { toolOf } from '../../../platform/kind';
import { toolsNotHere } from '../../../loader/set';

/* how deep list_items goes when nobody says, and at most; how many lines it answers at most */
const DEPTH = 2;
const DEEPEST = 8;
const MOST_LINES = 300;

const ITEM = (what: string) => ({ type: 'string', description: `The id of ${what}, as list_items gives it.` }) as const;
const LEVEL = ITEM('the project, area or group whose canvas it is');
const ON_CANVAS = {
  type: 'string',
  description: 'An item on that canvas: its id, or its name where no other item of the canvas has it.',
} as const;

const words = (args: Readonly<Record<string, unknown>>, name: string): string => {
  const value = args[name];
  if (typeof value === 'string' && value.trim()) {
    return value.trim();
  }
  throw new Refused('invalid', `"${name}" is a text that is not empty.`);
};
const maybeWords = (args: Readonly<Record<string, unknown>>, name: string): string | undefined =>
  typeof args[name] === 'string' && (args[name] as string).trim() ? (args[name] as string).trim() : undefined;
const whole = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : undefined;

/** The functions of the hierarchy and of the canvas of its levels, for the person whose call asked. */
export function hierarchyTools(
  workspace: Workspace,
  opened: Opened,
  nextCall: () => Call,
  readable: (node: Node) => boolean,
): AgentTool[] {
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

  /* to another level, or to another place in its own: the same command as the Explorer's Move, Move Up, Move Down
     and a row dragged between two others */
  const placeItem: AgentTool = {
    name: 'move_item',
    title: 'Move an item of the hierarchy',
    effect: { does: 'changes' },
    description:
      'Moves an item of the hierarchy to another area or group, or to another place among the items of its own: before one of them, or last. The order is kept in the project files.',
    parameters: {
      type: 'object',
      properties: {
        item: ITEM('the item'),
        to: {
          type: 'string',
          description:
            'The id of the project, area or group it goes to, as list_items gives it; without it, the one it is in now.',
        },
        before: {
          type: 'string',
          description:
            'The id of the item of that level it goes before, as list_items gives it; without it, it goes last.',
        },
      },
      required: ['item'],
    },
    run: async args => {
      const node = await nodeOf(words(args, 'item'));
      if (!node.parent) {
        throw new Refused('invalid', 'The project itself stays where it is.');
      }
      const toId = maybeWords(args, 'to');
      const to = toId ? await levelOf(toId) : node.parent;
      await disk.children(to);
      const beforeId = maybeWords(args, 'before');
      const before = beforeId ? (to.held?.children ?? []).find(child => child.id === beforeId) : undefined;
      if (beforeId && !before) {
        throw new Refused(
          'invalid',
          `No item of "${to.found.name}" has the id "${beforeId}". list_items gives the ids.`,
        );
      }
      if (before === node) {
        throw new Refused('invalid', `"${node.found.name}" cannot go before itself.`);
      }
      await server.run(
        Solution.method.move,
        { projectId, itemId: node.id, parentId: to.id, beforeId: before?.id ?? '' },
        nextCall(),
      );
      const where = before ? `before "${before.found.name}" in "${to.found.name}"` : `last in "${to.found.name}"`;
      return {
        said: `Moved "${node.found.name}" ${where}.`,
        changed: [node.id, to.id],
        step: `Moved ${node.found.name}`,
      };
    },
  };

  const renameFile: AgentTool = {
    name: 'rename_file',
    title: 'Rename the file of an item',
    effect: { does: 'changes' },
    description:
      'Gives the file or folder of an item of the hierarchy another name on disk. The item keeps its name and its id. A file kept as one file keeps the ending of its kind, as .md for a Markdown document.',
    parameters: {
      type: 'object',
      properties: {
        item: ITEM('the item'),
        file: { type: 'string', description: 'Its new name on disk, with its ending, as notes.md: no folder.' },
      },
      required: ['item', 'file'],
    },
    run: async args => {
      const node = await nodeOf(words(args, 'item'));
      const [was, name] = [node.found.disk, words(args, 'file')];
      await server.run(Solution.method.renameFile, { projectId, itemId: node.id, name, path: '' }, nextCall());
      return {
        said: `Renamed the file of "${node.found.name}" from ${was} to ${name}.`,
        changed: [node.id],
        step: `Renamed the file of ${node.found.name}`,
      };
    },
  };

  const addFile: AgentTool = {
    name: 'add_file',
    title: 'Add an empty file to a folder',
    effect: { does: 'adds' },
    description:
      'Makes a new empty file in the folder of the project, an area or a group, as New > File of the File System view does. It is a plain file, not an item: add_item adds items.',
    parameters: {
      type: 'object',
      properties: {
        parent: ITEM('the project, area or group whose folder it goes in'),
        file: { type: 'string', description: 'Its name on disk, with its ending, as notes.txt: no folder.' },
      },
      required: ['parent', 'file'],
    },
    run: async args => {
      const parent = await levelOf(words(args, 'parent'));
      const name = words(args, 'file');
      await server.run(Solution.method.addFile, { projectId, ownerId: parent.id, name, folder: '' }, nextCall());
      return {
        said: `Made the empty file ${name} in the folder of "${parent.found.name}".`,
        changed: [parent.id],
        step: `Added ${name} to ${parent.found.name}`,
      };
    },
  };

  const readCanvas: AgentTool = {
    name: 'read_canvas',
    title: 'Read a canvas of the hierarchy',
    effect: { does: 'reads' },
    description:
      'Reads the canvas of the project, an area or a group: the items on it and where they stand, the arrows between them, its notes, and the kinds add_item can add to it.',
    parameters: { type: 'object', properties: { level: LEVEL }, required: ['level'] },
    run: async args => {
      const level = await levelOf(words(args, 'level'));
      return {
        said: `The canvas of "${level.found.name}", a ${labelOf(level)}:\n\n${await canvasOf(level)}`,
        step: `Read the canvas of ${level.found.name}`,
      };
    },
  };

  const colours = options()['note-colours'];
  const COLOUR = { type: 'string', description: 'Its colour.', enum: colours } as const;
  const addNote: AgentTool = {
    name: 'canvas_add_note',
    title: 'Add a note to a canvas',
    effect: { does: 'adds' },
    description:
      'Adds a note to the canvas of the project, an area or a group. Its text is Markdown. Without x and y it goes beside what is on the canvas. It is for the canvas of the hierarchy, not for a document: text in a scribbles document goes there with its own functions.',
    parameters: {
      type: 'object',
      properties: {
        level: LEVEL,
        text: { type: 'string', description: 'What it says, in Markdown.' },
        colour: COLOUR,
        x: { type: 'number', description: 'Where its top left corner goes, across.' },
        y: { type: 'number', description: 'Where its top left corner goes, down.' },
        width: { type: 'number', description: 'How wide it is; 220 where none.' },
        height: { type: 'number', description: 'How high it is; 150 where none.' },
      },
      required: ['level', 'text'],
    },
    run: async args => {
      const level = await levelOf(words(args, 'level'));
      const [x, y] = [whole(args.x), whole(args.y)];
      const place = x === undefined || y === undefined ? besideAll(level) : { x, y };
      const { noteId } = await server.run(
        Levels.method.addNote,
        {
          projectId,
          itemId: level.id,
          text: words(args, 'text'),
          colour: maybeWords(args, 'colour') ?? '',
          box: { ...place, width: whole(args.width) ?? 0, height: whole(args.height) ?? 0 },
        },
        nextCall(),
      );
      return {
        said: `Added note ${noteId} to "${level.found.name}" at x ${place.x}, y ${place.y}.`,
        changed: [level.id],
        step: `Added a note to ${level.found.name}`,
      };
    },
  };
  /* a place right of everything on a level's canvas, at the height of its top */
  const besideAll = (level: Node): { x: number; y: number } => {
    const boxes = [
      ...placesOf(level).map(place => ({ x: place.x, y: place.y, right: place.x + 200 })),
      ...(settingsOf(level)?.notes ?? []).map(note => ({
        x: note.box?.x ?? 0,
        y: note.box?.y ?? 0,
        right: (note.box?.x ?? 0) + (note.box?.width ?? 0),
      })),
    ];
    if (!boxes.length) {
      return { x: 0, y: 0 };
    }
    return { x: Math.max(...boxes.map(box => box.right)) + 60, y: Math.min(...boxes.map(box => box.y)) };
  };
  const NOTE = { type: 'string', description: 'The id of the note, as read_canvas gives it.' } as const;
  const changeNote: AgentTool = {
    name: 'canvas_change_note',
    title: 'Change a note on a canvas',
    effect: { does: 'changes' },
    description:
      "Changes a note on a canvas: its text, its colour, its place or its size. Only what is given changes. The text of a note that shows a Markdown document is that document: changing it changes the document's file.",
    parameters: {
      type: 'object',
      properties: {
        level: LEVEL,
        note: NOTE,
        text: { type: 'string', description: 'What it says from now on, in Markdown.' },
        colour: COLOUR,
        x: { type: 'number', description: 'Across.' },
        y: { type: 'number', description: 'Down.' },
        width: { type: 'number', description: 'How wide.' },
        height: { type: 'number', description: 'How high.' },
      },
      required: ['level', 'note'],
    },
    run: async args => {
      const level = await levelOf(words(args, 'level'));
      const noteId = words(args, 'note');
      const note = settingsOf(level)?.notes?.find(one => one.id === noteId);
      if (!note) {
        throw new Refused('gone', `"${level.found.name}" has no note ${noteId}. read_canvas lists its notes.`);
      }
      const moved = ['x', 'y', 'width', 'height'].some(key => whole(args[key]) !== undefined);
      await server.run(
        Levels.method.changeNote,
        {
          projectId,
          itemId: level.id,
          noteId,
          ...(typeof args.text === 'string' ? { text: args.text } : {}),
          ...(maybeWords(args, 'colour') ? { colour: maybeWords(args, 'colour') } : {}),
          ...(moved
            ? {
                box: {
                  x: whole(args.x) ?? note.box?.x ?? 0,
                  y: whole(args.y) ?? note.box?.y ?? 0,
                  width: whole(args.width) ?? note.box?.width ?? 0,
                  height: whole(args.height) ?? note.box?.height ?? 0,
                },
              }
            : {}),
        },
        nextCall(),
      );
      return { said: `Changed note ${noteId}.`, changed: [level.id], step: `Changed a note on ${level.found.name}` };
    },
  };
  const removeNote: AgentTool = {
    name: 'canvas_remove_note',
    title: 'Remove a note from a canvas',
    effect: { does: 'removes' },
    description:
      'Takes a note away from a canvas. A note that shows a Markdown document is not deleted with its document: the document shows as its card again.',
    parameters: { type: 'object', properties: { level: LEVEL, note: NOTE }, required: ['level', 'note'] },
    run: async args => {
      const level = await levelOf(words(args, 'level'));
      const noteId = words(args, 'note');
      await server.run(Levels.method.removeNote, { projectId, itemId: level.id, noteId }, nextCall());
      return { said: `Took note ${noteId} away.`, changed: [level.id], step: `Took a note from ${level.found.name}` };
    },
  };
  const showAs: AgentTool = {
    name: 'canvas_show_document_as',
    title: 'Show a document on a canvas as a note or as a card',
    effect: { does: 'changes' },
    description:
      "Shows a Markdown document of a canvas as a note in the place of its card, or as its card again. As a note its colour, place and size are kept on the canvas, and its text is the document's own file: canvas_change_note changes either.",
    parameters: {
      type: 'object',
      properties: {
        level: LEVEL,
        item: ON_CANVAS,
        as: { type: 'string', description: 'How it shows from now on.', enum: ['note', 'card'] },
        colour: COLOUR,
      },
      required: ['level', 'item', 'as'],
    },
    run: async args => {
      const level = await levelOf(words(args, 'level'));
      const child = childOf(level, words(args, 'item'));
      const as = words(args, 'as');
      if (as !== 'note' && as !== 'card') {
        throw new Refused('invalid', '"as" is note or card.');
      }
      const note = settingsOf(level)?.notes?.find(one => one.of === child.id);
      if (as === 'card') {
        if (!note) {
          return { said: `"${child.found.name}" shows as its card already.`, changed: [] };
        }
        await server.run(Levels.method.removeNote, { projectId, itemId: level.id, noteId: note.id }, nextCall());
        return {
          said: `"${child.found.name}" shows as its card again.`,
          changed: [level.id],
          step: `Showed ${child.found.name} as a card`,
        };
      }
      if (note) {
        return { said: `"${child.found.name}" shows as note ${note.id} already.`, changed: [] };
      }
      const place = placesOf(level).find(one => one.itemId === child.id) ?? besideAll(level);
      const { noteId } = await server.run(
        Levels.method.addNote,
        {
          projectId,
          itemId: level.id,
          of: child.id,
          colour: maybeWords(args, 'colour') ?? '',
          box: { x: Math.round(place.x), y: Math.round(place.y), width: 320, height: 240 },
        },
        nextCall(),
      );
      return {
        said: `"${child.found.name}" shows as note ${noteId}; its text is its own file.`,
        changed: [level.id],
        step: `Showed ${child.found.name} as a note`,
      };
    },
  };
  const arrow =
    (add: boolean): AgentTool['run'] =>
    async args => {
      const level = await levelOf(words(args, 'level'));
      const [from, to] = [childOf(level, words(args, 'from')), childOf(level, words(args, 'to'))];
      const ends = add ? { fromId: from.id, toId: to.id } : { fromWas: from.id, toWas: to.id };
      await server.run(Levels.method.setFlow, { projectId, itemId: level.id, ...ends }, nextCall());
      const which = `"${from.found.name}" → "${to.found.name}"`;
      return {
        said: add ? `Drew the arrow ${which}.` : `Took the arrow ${which} away.`,
        changed: [level.id],
        step: `${add ? 'Drew' : 'Took away'} the arrow ${from.found.name} → ${to.found.name}`,
      };
    };
  const connect: AgentTool = {
    name: 'canvas_add_arrow',
    title: 'Draw an arrow on a canvas',
    effect: { does: 'adds', repeatable: true },
    description: 'Draws an arrow on a canvas, from one of its items to another: one arrow at most for each pair.',
    parameters: {
      type: 'object',
      properties: { level: LEVEL, from: ON_CANVAS, to: ON_CANVAS },
      required: ['level', 'from', 'to'],
    },
    run: arrow(true),
  };
  const disconnect: AgentTool = {
    name: 'canvas_remove_arrow',
    title: 'Remove an arrow from a canvas',
    effect: { does: 'removes' },
    description: 'Takes an arrow away from a canvas.',
    parameters: connect.parameters,
    run: arrow(false),
  };
  const moveItem: AgentTool = {
    name: 'canvas_move_item',
    title: 'Move an item on a canvas',
    effect: { does: 'changes' },
    description:
      'Moves an item of a canvas to a place: the middle of its card. It is where the person sees it; it is not a step Undo takes back.',
    parameters: {
      type: 'object',
      properties: {
        level: LEVEL,
        item: ON_CANVAS,
        x: { type: 'number', description: 'Across.' },
        y: { type: 'number', description: 'Down.' },
      },
      required: ['level', 'item', 'x', 'y'],
    },
    run: async args => {
      const level = await levelOf(words(args, 'level'));
      const child = childOf(level, words(args, 'item'));
      const [x, y] = [whole(args.x) ?? 0, whole(args.y) ?? 0];
      const places = placesOf(level).filter(place => place.itemId !== child.id);
      await server.run(
        Levels.method.setLayout,
        { projectId, itemId: level.id, places: [...places, { itemId: child.id, x, y }] },
        nextCall(),
      );
      return {
        said: `Moved "${child.found.name}" to x ${x}, y ${y}.`,
        changed: [level.id],
        step: `Moved ${child.found.name} on ${level.found.name}`,
      };
    },
  };

  return [
    listItems,
    readCanvas,
    addItem,
    renameItem,
    placeItem,
    renameFile,
    addFile,
    addNote,
    changeNote,
    removeNote,
    showAs,
    connect,
    disconnect,
    moveItem,
  ];
}

/** What the agent is told of the hierarchy, beside what Plicea tells it. */
export const HIERARCHY_ABOUT =
  'A project is one hierarchy: areas and groups hold diagrams, designers, documents and files, and the project, each area and each group has a canvas, where its items stand as cards, with arrows between them and notes beside them. list_items shows the hierarchy and its ids; read_canvas reads a canvas; add_item adds a new item, which its own functions then fill; move_item moves an item to another level or to another place in its own, which is the order the Explorer shows; the canvas_ functions draw notes and arrows and move cards.';
