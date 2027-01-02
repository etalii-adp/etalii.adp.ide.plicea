/* What the agent can do with the items of a Kanban board; what it does with its columns and swimlanes is in entries.ts. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  MOST_IMPORTED,
  agentFunction,
  copyOf,
  importEach,
  numberArg,
  refusedSaid,
  textArg,
} from '../../../../../../core/platform/service/agent-kit';
import { columnOf, laneOf } from '../../format/board';
import { addColumn, addItem, addLane, moveItems, removeParts } from '../../format/operations';
import { matches } from '../../format/search';
import { ABOUT, COLUMN, ITEM, WHERE, isGiven, placeArg, setItem } from './arguments';
import { type Args, type Doc, columnNamed, itemNamed, itemSaid, laneNamed, placeSaid } from './describe';

const MOST_FOUND = 200;

/* an entry of an import names a column and a swimlane that may not be there yet: they are added as they come */
function withPlaces(doc: Doc, args: Args): void {
  const [column, lane] = [textArg(args, 'column', true), textArg(args, 'swimlane', true)];
  const has = (list: ReadonlyArray<{ id: string; name: string }>, name: string): boolean =>
    list.some(one => one.id === name || one.name.toLowerCase() === name.toLowerCase());
  if (column && !has(doc.columns, column)) {
    addColumn(doc, { name: column });
  }
  if (lane && !has(doc.lanes, lane)) {
    addLane(doc, { name: lane });
  }
}
/* adds an item of what was given, and answers its id: made on a copy first, so that a mistake leaves the board alone */
function made(doc: Doc, args: Args, places = false): string {
  const trial = copyOf(doc);
  textArg(args, 'title');
  if (places) {
    withPlaces(trial, args);
  }
  const id = addItem(trial, {}, placeArg(trial, args));
  setItem(trial, id, args);
  Object.assign(doc, trial);
  return id;
}

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  agentFunction<Doc>(
    'find_board_items',
    `Finds items by their words, a tag, who they are assigned to, their column or their swimlane, with their whole description. What is not given is not asked of them. ${MOST_FOUND} at most.`,
    {
      words: { type: 'string', description: 'Words that all have to be in the title, the description or the tags.' },
      tag: { type: 'string', description: 'A tag the item has to have.' },
      assignee: {
        type: 'string',
        description: 'The name of who it is assigned to; an empty text finds what is assigned to nobody.',
      },
      column: COLUMN,
      swimlane: { type: 'string', description: 'The swimlane, by its id or its name; an empty text for in none.' },
      limit: {
        type: 'integer',
        minimum: 1,
        maximum: MOST_FOUND,
        description: 'How many are listed at most; 50 where it is not given.',
      },
    },
    [],
    (doc, args) => {
      const words = textArg(args, 'words', true);
      const tag = textArg(args, 'tag', true).replace(/^#/, '').toLowerCase();
      const assignee = textArg(args, 'assignee', true).toLowerCase();
      const column = isGiven(args, 'column') ? columnNamed(doc, textArg(args, 'column')) : undefined;
      const said = textArg(args, 'swimlane', true);
      const lane = said ? laneNamed(doc, said) : undefined;
      const limit = Math.min(MOST_FOUND, Math.max(1, numberArg(args, 'limit', true) ?? 50));
      const found = doc.items.filter(
        item =>
          matches(item, words) &&
          (!tag || !!item.tags?.some(one => one.toLowerCase() === tag)) &&
          (!isGiven(args, 'assignee') || (item.assignee ?? '').toLowerCase() === assignee) &&
          (!column || columnOf(doc, item) === column) &&
          (!isGiven(args, 'swimlane') || laneOf(doc, item) === lane),
      );
      return {
        said: [
          `${found.length} ${found.length === 1 ? 'item' : 'items'}${found.length > limit ? `, the first ${limit} are` : ''}:`,
          ...found.slice(0, limit).map(item => `${itemSaid(item, 2000)}; ${placeSaid(doc, item)}`),
        ].join('\n'),
      };
    },
  ),
  agentFunction<Doc>(
    'add_board_item',
    'Adds an item. Without a column it goes to the first one, and without a swimlane it is in none.',
    { ...ABOUT, ...WHERE },
    ['title'],
    (before, args) => {
      const doc = copyOf(before);
      const item = itemNamed(doc, made(doc, args));
      return {
        document: doc,
        said: `Added "${item.title}" (id ${item.id}) ${placeSaid(doc, item)}.`,
        label: `Add ${item.title}`,
      };
    },
  ),
  agentFunction<Doc>(
    'change_board_item',
    'Changes what is said of an item: its title, description, assignee, tags, color and what it leads to. What is not given stays as it is. To put it elsewhere on the board, use move_board_item.',
    { board_item: ITEM, ...ABOUT },
    ['board_item'],
    (before, args) => {
      const doc = copyOf(before);
      const item = itemNamed(doc, textArg(args, 'board_item'));
      const was = item.title;
      if (!setItem(doc, item.id, args)) {
        throw new Error(`Say what to change: ${Object.keys(ABOUT).join(', ')}.`);
      }
      return { document: doc, said: `Changed "${was}". It is now:\n${itemSaid(item)}`, label: `Change ${was}` };
    },
  ),
  agentFunction<Doc>(
    'move_board_item',
    'Moves an item to another column or swimlane, or to another place in the order of where it is. What is not given stays as it is.',
    { board_item: ITEM, ...WHERE },
    ['board_item'],
    (before, args) => {
      const doc = copyOf(before);
      const item = itemNamed(doc, textArg(args, 'board_item'));
      if (!Object.keys(WHERE).some(name => isGiven(args, name))) {
        throw new Error('Say where it goes: column, swimlane or before.');
      }
      const from = { column: columnOf(doc, item)?.id ?? item.column, ...(item.lane ? { lane: item.lane } : {}) };
      const place = placeArg(doc, args, from);
      if (place && place.before !== item.id) {
        moveItems(doc, [item.id], place);
      }
      return {
        document: doc,
        said: `"${item.title}" is now ${placeSaid(doc, item)}.`,
        label: `Move ${item.title}`,
      };
    },
  ),
  agentFunction<Doc>(
    'import_board_items',
    `Adds many items at once, as one change, each after the ones before it. A column or a swimlane that is not there yet is added. One that is wrong is refused alone, with its place in the list and why; the others are added. ${MOST_IMPORTED} at most.`,
    {
      items: {
        type: 'array',
        minItems: 1,
        maxItems: MOST_IMPORTED,
        description: 'The items.',
        items: {
          type: 'object',
          properties: { ...ABOUT, column: WHERE.column, swimlane: WHERE.swimlane },
          required: ['title'],
        },
      },
    },
    ['items'],
    (before, args) => {
      const doc = copyOf(before);
      const { taken, refused } = importEach(args, 'items', entry => void made(doc, entry, true));
      const said = `${taken} ${taken === 1 ? 'item' : 'items'}`;
      return { document: doc, said: `Added ${said}. ${refusedSaid(refused)}`.trim(), label: `Add ${said}` };
    },
  ),
  agentFunction<Doc>(
    'remove_board_item',
    'Takes an item away from the board. An item that is done is moved to the last column instead.',
    { board_item: ITEM },
    ['board_item'],
    (before, args) => {
      const doc = copyOf(before);
      const item = itemNamed(doc, textArg(args, 'board_item'));
      removeParts(doc, [item.id]);
      return { document: doc, said: `Took "${item.title}" away.`, label: `Remove ${item.title}` };
    },
  ),
];
