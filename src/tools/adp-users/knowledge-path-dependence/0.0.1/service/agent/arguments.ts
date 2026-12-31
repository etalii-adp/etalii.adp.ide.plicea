/* What the functions of a path dependency graph for the agent take, and how what is given is checked and set. */
import type { PathHappened, PathWay } from '../../document';
import { HAPPENED, LEAST, MOST } from '../../disk/values';
import { type PathText, placeOf, rename, setText, setWay } from '../../format/operations';
import { numberArg, textArg } from '../../../../../../core/platform/service/agent-kit';
import { iconLibrary } from '../../../../../../core/platform/kind/symbols';
import type { Args, Doc } from './describe';

export const STEP = { type: 'string', description: 'A step, by its id or its name.' } as const;
export const FROM = { ...STEP, description: 'The step it begins at, by its id or its name.' } as const;
export const TO = { ...STEP, description: 'The step it leads to, by its id or its name.' } as const;
export const PATH = {
  type: 'string',
  description: 'A path, by its id or its name; or leave it out and give from and to.',
} as const;
export const GRAVITY = { type: 'string', description: 'What gives gravity, by its id or its name.' } as const;
export const NAME = { type: 'string', description: 'What it is called: a few words.' } as const;
const percent = (description: string) => ({ type: 'integer', minimum: 0, maximum: 100, description }) as const;
export const STRENGTH = percent('How strongly it holds everybody on the path, from 0 to 100.');
export const VALUES = {
  pull: percent('How strongly it draws by itself, from 0 to 100.'),
  distance: percent('How far it departs from what is there, from 0 (nothing changes) to 100 (everything does).'),
} as const;
export const HAPPENED_AT = {
  type: 'string',
  enum: [...HAPPENED],
  description: 'What happened at its door; unknown for what lies ahead.',
} as const;
export const LOOKS = {
  note: { type: 'string', description: 'What is known about it, and where from; an empty text takes it away.' },
  icon: {
    type: 'string',
    description: 'An icon beside its name, by the name find_icons gives it; an empty text takes it away.',
  },
} as const;
export const WHEN = {
  type: 'string',
  description: 'When it was or could be, in words, as "1873" or "the 2030s"; an empty text takes it away.',
} as const;
export const PLACE = {
  x: { type: 'number', description: 'Where it is on the canvas from left to right; one step is 156 wide.' },
  y: { type: 'number', description: 'Where it is on the canvas from top to bottom; one step is 56 high.' },
} as const;

/* the place an operation answered */
export const made = (element: string): number => placeOf(element)?.at ?? -1;

/* a whole number from 0 to 100, where one is given */
export function percentArg(args: Args, name: string): number | undefined {
  const value = numberArg(args, name);
  if (value !== undefined && (!Number.isInteger(value) || value < LEAST || value > MOST)) {
    throw new Error(`${name} is a whole number from ${LEAST} to ${MOST}.`);
  }
  return value;
}
function happenedArg(args: Args): PathHappened | undefined {
  const given = textArg(args, 'happened', true);
  const found = HAPPENED.find(one => one === given);
  if (given && !found) {
    throw new Error(`happened is one of ${HAPPENED.join(', ')}.`);
  }
  return found;
}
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
const TEXTS = ['when', 'note', 'icon'] as const satisfies readonly PathText[];
/* sets the name and the texts that are given, and answers whether any was */
export function setTexts(doc: Doc, element: string, args: Args): boolean {
  let any = false;
  if (args.name !== undefined && args.name !== null) {
    const name = textArg(args, 'name', element.startsWith('w.'));
    rename(doc, element, name);
    any = true;
  }
  for (const one of TEXTS) {
    if (args[one] === undefined || args[one] === null) {
      continue;
    }
    setText(doc, element, one, one === 'icon' ? iconArg(args, one) : textArg(args, one, true));
    any = true;
  }
  return any;
}
/* sets what a path says as far as it is given, and answers whether any of it was */
export function setValues(doc: Doc, at: number, args: Args, ends: Partial<Pick<PathWay, 'from' | 'to'>> = {}): boolean {
  const [pull, distance, happened] = [percentArg(args, 'pull'), percentArg(args, 'distance'), happenedArg(args)];
  const to = {
    ...ends,
    ...(pull === undefined ? {} : { pull }),
    ...(distance === undefined ? {} : { distance }),
    ...(happened === undefined ? {} : { happened }),
  };
  setWay(doc, at, to);
  return Object.keys(to).length > 0;
}
