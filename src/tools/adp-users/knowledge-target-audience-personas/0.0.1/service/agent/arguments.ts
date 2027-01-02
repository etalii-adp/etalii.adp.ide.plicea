/* What the functions of a target audience personas diagram for the agent take, and how what is given is checked and
   set. */
import type { PersonaColor, PersonaSort } from '../../document';
import { COLORS, SORTS } from '../../disk/values';
import { write } from '../../format/entries';
import { idOfElement, placeOf, rename, setColor, setIcon, sortOf } from '../../format/operations';
import { numberArg, textArg } from '../../../../../../core/platform/service/agent-kit';
import { iconLibrary } from '../../../../../../core/platform/kind/symbols';
import { type Args, type Doc, entryIn } from './describe';

export const TOPIC = { type: 'string', description: 'A topic, by its id or its name.' } as const;
export const PERSONA = { type: 'string', description: 'A persona, by its id or its name.' } as const;
export const OPINION = {
  type: 'string',
  description: 'An opinion, by its id or its name; or leave it out and give the persona and the topic it joins.',
} as const;
export const NAME = { type: 'string', description: 'What it is called: a few words.' } as const;
export const SAYS = {
  type: 'string',
  description: 'The opinion in a few words, as "Worried about the cost"; an empty text takes it away.',
} as const;
export const COLOR_OF = {
  type: 'string',
  enum: [...COLORS, 'none'],
  description: 'The color it is drawn in; none for the color of its sort.',
} as const;
export const ICON_OF = {
  type: 'string',
  description: 'The icon of the topic, by the name find_icons gives it; an empty text takes it away.',
} as const;
export const SORT = {
  type: 'string',
  enum: [...SORTS],
  description: 'What the entry describes: every topic, every persona or every opinion.',
} as const;
export const ENTRY = { type: 'string', description: 'The entry, by its id or its name.' } as const;
export const PLACE = {
  x: { type: 'number', description: 'Where it is on the canvas from left to right; a topic is 190 wide.' },
  y: { type: 'number', description: 'Where it is on the canvas from top to bottom; a persona is 104 high.' },
} as const;
export const DESCRIPTIONS = {
  type: 'array',
  maxItems: 50,
  description: 'What is written under its entries. An entry that is not named stays as it is.',
  items: {
    type: 'object',
    properties: {
      entry: { type: 'string', description: 'An entry its sort has, by its id or its name.' },
      text: { type: 'string', description: 'What to write under it; an empty text takes what is there away.' },
    },
    required: ['entry'],
  },
} as const;

/* the place an operation answered */
export const made = (element: string): number => placeOf(element)?.at ?? -1;

/* where something is put, as far as that is given */
export const placeArg = (args: Args): { x?: number; y?: number } => {
  const [x, y] = [numberArg(args, 'x', true), numberArg(args, 'y', true)];
  return { ...(x === undefined ? {} : { x }), ...(y === undefined ? {} : { y }) };
};
/* both of them, or neither */
export function pointArg(args: Args): { x: number; y: number } | undefined {
  const { x, y } = placeArg(args);
  if ((x === undefined) !== (y === undefined)) {
    throw new Error('Give both x and y, or neither to let it find a place.');
  }
  return x === undefined || y === undefined ? undefined : { x, y };
}
/** What an entry describes, as it is given. */
export function sortArg(args: Args): PersonaSort {
  const given = textArg(args, 'of');
  const found = SORTS.find(one => one === given);
  if (!found) {
    throw new Error(`of is one of ${SORTS.join(', ')}.`);
  }
  return found;
}
function colorArg(args: Args): PersonaColor | undefined {
  const given = textArg(args, 'color');
  const found = COLORS.find(one => one === given);
  if (!found && given !== 'none') {
    throw new Error(`color is one of ${COLORS.join(', ')}, or none.`);
  }
  return found;
}
/* The name of an icon, or an empty text for none: one the icon picker offers, wherever its icons are known, which they
   are where the agent runs. */
function iconArg(args: Args): string {
  const icon = textArg(args, 'icon', true);
  const { groups } = iconLibrary();
  if (icon && groups.length && !groups.some(([, icons]) => icons.some(one => one.name === icon))) {
    throw new Error(`No icon is called "${icon}". find_icons gives the names.`);
  }
  return icon;
}
const isGiven = (args: Args, name: string): boolean => args[name] !== undefined && args[name] !== null;

/** Takes each entry of a list that is given; the first mistake refuses them all, so that none is half written. */
export function eachOf(args: Args, list: string, take: (one: Args) => void): number {
  const given = args[list];
  if (!Array.isArray(given)) {
    throw new Error(`${list} is a list.`);
  }
  given.forEach((one: unknown, at) => {
    try {
      if (typeof one !== 'object' || one === null || Array.isArray(one)) {
        throw new Error('it is no object');
      }
      take(one as Args);
    } catch (error) {
      throw new Error(`${list} ${at + 1}: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
    }
  });
  return given.length;
}
/** Writes the descriptions that are given, and answers whether there were any. */
export function writeTexts(doc: Doc, element: string, args: Args): boolean {
  const [id, sort] = [idOfElement(doc, element), sortOf(element)];
  if (!isGiven(args, 'descriptions') || !id || !sort) {
    return false;
  }
  const many = eachOf(args, 'descriptions', one => {
    write(doc, id, entryIn(doc, sort, textArg(one, 'entry')), textArg(one, 'text', true));
  });
  return many > 0;
}
/** Sets what is given of how an element is called, drawn and described, and answers whether any was. */
export function setGiven(doc: Doc, element: string, args: Args): boolean {
  const sort = sortOf(element);
  const named = isGiven(args, 'name');
  if (named) {
    rename(doc, element, textArg(args, 'name', sort === 'opinion'));
  }
  const colored = isGiven(args, 'color');
  if (colored) {
    setColor(doc, element, colorArg(args));
  }
  const drawn = sort === 'topic' && isGiven(args, 'icon');
  if (drawn) {
    setIcon(doc, element, iconArg(args));
  }
  return writeTexts(doc, element, args) || named || colored || drawn;
}
