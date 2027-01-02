/* What the functions of a Kanban board for the agent take, read and checked before anything changes; a mistake is said
   in words. */
import type { AgentParameter } from '../../../../../../core/platform/service/agent';
import { numberArg, textArg, textsArg } from '../../../../../../core/platform/service/agent-kit';
import type { KanbanColor } from '../../document';
import { COLORS, MOST_LIMIT, isColor } from '../../disk/values';
import { type Place, rename, setColor, setLimit, setSaid, setTags } from '../../format/operations';
import { type Args, type Doc, columnNamed, itemNamed, laneNamed } from './describe';

export const ITEM = { type: 'string', description: 'The item, by its id or its title.' } as const;
export const COLUMN = { type: 'string', description: 'The column, by its id or its name.' } as const;
export const LANE = { type: 'string', description: 'The swimlane, by its id or its name.' } as const;
export const COLOR = {
  type: 'string',
  enum: ['', ...COLORS],
  description: 'Its color; an empty text for none.',
} as const;
export const NAME = { type: 'string', description: 'What it is called: a word or a few.' } as const;
export const LIMIT = {
  type: 'integer',
  minimum: 0,
  maximum: MOST_LIMIT,
  description: 'How many items it holds at most; 0 for any number.',
} as const;
/* where an item goes */
export const WHERE = {
  column: COLUMN,
  swimlane: {
    type: 'string',
    description: 'The swimlane, by its id or its name; an empty text for none.',
  },
  before: {
    type: 'string',
    description: 'The item of that place it comes before, by its id or its title; it comes last where it is not given.',
  },
} as const satisfies Readonly<Record<string, AgentParameter>>;
/* what is said of an item */
export const ABOUT = {
  title: { type: 'string', description: 'What has to be done, in a few words.' },
  description: {
    type: 'string',
    description: 'What it is about, in Markdown, as with "- [ ] " for a step. An empty text takes it away.',
  },
  assignee: { type: 'string', description: 'The name of who does it; an empty text for nobody.' },
  tags: { type: 'array', items: { type: 'string' }, description: 'All of its tags, each a word or two, without a #.' },
  color: COLOR,
  leads_to: {
    type: 'string',
    description: 'The id of the item of the project it leads to; an empty text for none.',
  },
} as const satisfies Readonly<Record<string, AgentParameter>>;

/** Whether an argument was given, also as an empty text. */
export const isGiven = (args: Args, name: string): boolean => args[name] !== undefined && args[name] !== null;
/** A color that was given: '' for none. */
export function colorArg(args: Args): KanbanColor | '' {
  const color = textArg(args, 'color', true);
  if (color && !isColor(color)) {
    throw new Error(`color is one of ${COLORS.join(', ')}.`);
  }
  return isColor(color) ? color : '';
}
/** Gives a column or a swimlane what was said of it, and says whether anything was. */
export function setEntry(doc: Doc, id: string, args: Args): boolean {
  if (isGiven(args, 'name')) {
    rename(doc, id, textArg(args, 'name'));
  }
  if (isGiven(args, 'color')) {
    setColor(doc, id, colorArg(args));
  }
  if (isGiven(args, 'limit')) {
    setLimit(doc, id, numberArg(args, 'limit', true));
  }
  return ['name', 'color', 'limit'].some(name => isGiven(args, name));
}
const SAID = [
  ['description', 'text'],
  ['assignee', 'assignee'],
  ['leads_to', 'link'],
] as const;
/** Gives an item what was said of it, and says whether anything was. */
export function setItem(doc: Doc, id: string, args: Args): boolean {
  if (isGiven(args, 'title')) {
    rename(doc, id, textArg(args, 'title'));
  }
  for (const [name, field] of SAID) {
    if (isGiven(args, name)) {
      setSaid(doc, id, field, textArg(args, name, true));
    }
  }
  if (isGiven(args, 'tags')) {
    setTags(doc, id, textsArg(args, 'tags'));
  }
  if (isGiven(args, 'color')) {
    setColor(doc, id, colorArg(args));
  }
  return Object.keys(ABOUT).some(name => isGiven(args, name));
}
/** Where an item goes, by what was given; what was not stays as from has it, and a new one begins in the first column. */
export function placeArg(doc: Doc, args: Args, from?: { column: string; lane?: string }): Place | undefined {
  const column = isGiven(args, 'column') ? columnNamed(doc, textArg(args, 'column')).id : from?.column;
  const said = textArg(args, 'swimlane', true);
  const lane = said ? laneNamed(doc, said).id : isGiven(args, 'swimlane') ? undefined : from?.lane;
  const before = isGiven(args, 'before') ? itemNamed(doc, textArg(args, 'before')) : undefined;
  const to = column ?? before?.column ?? doc.columns[0]?.id;
  if (to === undefined) {
    return undefined;
  }
  if (!before) {
    return { column: to, lane };
  }
  const beside = { column: isGiven(args, 'column') ? to : before.column, lane: said ? lane : before.lane };
  if (before.column !== beside.column || before.lane !== beside.lane) {
    throw new Error(`"${before.title}" is in another place of the board: name an item of the place it goes to.`);
  }
  return { ...beside, before: before.id };
}
