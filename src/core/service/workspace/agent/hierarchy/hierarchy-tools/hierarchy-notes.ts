/* The agent's functions for notes, arrows and links on a canvas, and for moving an item. */
import type { AgentTool } from '../../function';
import { LEVEL, ON_CANVAS, maybeWords, whole, words } from '../hierarchy-arguments';
import { Levels } from '../../../../../storage/gen/adp/storage/v1/levels_pb';
import type { Node } from '../../../nodes';
import { Refused } from '../../../../../storage/backend';
import { stated } from '../../../../../platform/fields';
import type { Call } from '../../../../calls/core';
import type { HierarchyPlaceFunctionsParts } from './hierarchy-places';
import type { HierarchyItemFunctionsParts } from './hierarchy-items';

/** What the rest of it takes of this. */
export interface HierarchyNoteFunctionsParts {
  readonly addNote: AgentTool;
  readonly changeNote: AgentTool;
  readonly removeNote: AgentTool;
  readonly showAs: AgentTool;
  readonly connect: AgentTool;
  readonly disconnect: AgentTool;
  readonly moveItem: AgentTool;
}

/** The agent's functions for notes, arrows and links on a canvas, and for moving an item. */
export function hierarchyNoteFunctions(
  nextCall: () => Call,
  { COLOUR }: HierarchyPlaceFunctionsParts,
  { levelOf, server, projectId, placesOf, settingsOf, childOf }: HierarchyItemFunctionsParts,
): HierarchyNoteFunctionsParts {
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
        await server.run(
          Levels.method.removeNote,
          stated({ projectId, itemId: level.id, noteId: note.id }),
          nextCall(),
        );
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
  return { addNote, changeNote, removeNote, showAs, connect, disconnect, moveItem };
}
