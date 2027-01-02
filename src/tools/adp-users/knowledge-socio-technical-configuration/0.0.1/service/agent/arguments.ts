/* What the functions of a socio-technical configuration for the agent take, and how what is given is checked and set. */
import type { ConfigState } from '../../document';
import { COLORS, STATES } from '../../disk/values';
import { type ConfigText, rename, setText } from '../../format/operations';
import { placeOf } from '../../format/parts';
import { numberArg, textArg, textsArg } from '../../../../../../core/platform/service/agent-kit';
import { iconLibrary } from '../../../../../../core/platform/kind/symbols';
import { type Args, type Doc, topicAt } from './describe';
import { nth } from '../../../../../../core/platform/present';

export const TOPIC = { type: 'string', description: 'A topic, by its id or its name.' } as const;
export const RING = { type: 'string', description: 'A ring, by its id or its name.' } as const;
export const SEGMENT = { type: 'string', description: 'A segment, by its id or its name.' } as const;
export const ELEMENT = { type: 'string', description: 'An element, by its id or its name.' } as const;
export const PLACE = {
  type: 'string',
  description:
    'Where it is in the wheel: a segment, or a ring that is not cut into segments, by its id or its name, as "Finance" or "Rules and regulations".',
} as const;
export const NAME = { type: 'string', description: 'What it is called: a few words.' } as const;
export const TOPICS = {
  type: 'array',
  items: { type: 'string' },
  description:
    'The topics that rest on it, each by its id or its name. An element several topics rest on is what they share.',
} as const;
export const STATE = {
  type: 'string',
  enum: [...STATES],
  description:
    'How it stands: present (in place), needed (has to be there and is not yet) or strained (there, and under strain or challenged).',
} as const;
export const COLOR = { type: 'string', enum: [...COLORS], description: 'The color of its wheel.' } as const;
export const LOOKS = {
  note: { type: 'string', description: 'What is known about it, and where from; an empty text takes it away.' },
  icon: {
    type: 'string',
    description: 'An icon beside its name, by the name find_icons gives it; an empty text takes it away.',
  },
} as const;
export const WHY = {
  type: 'string',
  description: 'Why the two look alike, in a sentence; an empty text takes it away.',
} as const;
export const POSITION = {
  type: 'integer',
  minimum: 1,
  description: 'Its place, counted from 1.',
} as const;
export const MIDDLE = {
  x: { type: 'number', description: 'The middle of its wheel from left to right; a wheel is about 740 wide.' },
  y: { type: 'number', description: 'The middle of its wheel from top to bottom.' },
} as const;

/* the place an operation answered */
export const made = (element: string): number => placeOf(element)?.at ?? -1;
const given = (args: Args, name: string): boolean => args[name] !== undefined && args[name] !== null;

/** How an element stands, as the agent says it; one that is none is refused in words. */
export function stateArg(args: Args): ConfigState | undefined {
  const named = textArg(args, 'state', true);
  const found = STATES.find(one => one === named);
  if (named && !found) {
    throw new Error(`state is one of ${STATES.join(', ')}.`);
  }
  return found;
}
/** The color of a topic, as the agent says it; one that Plicea has not is refused in words. */
export function colorArg(args: Args): string | undefined {
  const named = textArg(args, 'color', true);
  const found = COLORS.find(one => one === named);
  if (named && !found) {
    throw new Error(`color is one of ${COLORS.join(', ')}.`);
  }
  return found;
}
/* a place counted from 1, as a place counted from 0 */
export function positionArg(args: Args, name = 'position'): number | undefined {
  const value = numberArg(args, name, true);
  if (value !== undefined && value < 1) {
    throw new Error(`${name} is counted from 1.`);
  }
  return value === undefined ? undefined : value - 1;
}
/* both of them, or neither */
export function middleArg(args: Args): { x: number; y: number } | undefined {
  const [x, y] = [numberArg(args, 'x'), numberArg(args, 'y')];
  if ((x === undefined) !== (y === undefined)) {
    throw new Error('Give both x and y, or neither to let the wheels stand in a circle.');
  }
  return x === undefined || y === undefined ? undefined : { x, y };
}
/* the ids of the topics a list names; nothing where the list is not given */
export function topicsArg(doc: Doc, args: Args, name: string): string[] | undefined {
  return given(args, name) ? textsArg(args, name).map(named => nth(doc.topics, topicAt(doc, named)).id) : undefined;
}

/* The name of an icon, or an empty text for none: one the icon picker offers, wherever its icons are known, which they
    are where the agent runs. */
function iconArg(args: Args, name: string): string {
  const icon = textArg(args, name, true);
  const { groups } = iconLibrary();
  if (icon && groups.length && !groups.some(([, icons]) => icons.some(one => one.name === icon))) {
    throw new Error(`No icon is called "${icon}". find_icons gives the names.`);
  }
  return icon;
}
const TEXTS = ['note', 'icon', 'why'] as const satisfies readonly ConfigText[];
/* sets the name and the texts that are given, and answers whether any was */
export function setTexts(doc: Doc, element: string, args: Args): boolean {
  let any = false;
  if (given(args, 'name')) {
    rename(doc, element, textArg(args, 'name'));
    any = true;
  }
  for (const one of TEXTS) {
    if (!given(args, one)) {
      continue;
    }
    setText(doc, element, one, one === 'icon' ? iconArg(args, one) : textArg(args, one, true));
    any = true;
  }
  return any;
}
