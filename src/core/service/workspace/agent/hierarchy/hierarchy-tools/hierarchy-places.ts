/* The agent's functions for where an item stands on a canvas, its file and its colours. */
import type { AgentTool } from '../../function';
import { ITEM, LEVEL, maybeWords, words } from '../hierarchy-arguments';
import { Refused } from '../../../../../storage/backend';
import { Solution } from '../../../../../storage/gen/adp/storage/v1/solution_pb';
import { present } from '../../../../../platform/present';
import { options } from '../../../../catalogue/kinds';
import type { Call } from '../../../../calls/core';
import type { HierarchyItemFunctionsParts } from './hierarchy-items';

/** What the rest of it takes of this. */
export interface HierarchyPlaceFunctionsParts {
  readonly COLOUR: { readonly type: 'string'; readonly description: 'Its colour.'; readonly enum: string[] };
  readonly readCanvas: AgentTool;
  readonly placeItem: AgentTool;
  readonly renameFile: AgentTool;
  readonly addFile: AgentTool;
}

/** The agent's functions for where an item stands on a canvas, its file and its colours. */
export function hierarchyPlaceFunctions(
  nextCall: () => Call,
  { nodeOf, levelOf, disk, server, projectId, labelOf, canvasOf }: HierarchyItemFunctionsParts,
): HierarchyPlaceFunctionsParts {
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
  const colours = present(options()['note-colours'], "options()['note-colours']");
  const COLOUR = { type: 'string', description: 'Its colour.', enum: colours } as const;
  return { COLOUR, readCanvas, placeItem, renameFile, addFile };
}
