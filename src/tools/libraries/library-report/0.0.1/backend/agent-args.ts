/* How the agent's functions describe what they take, and how it is read. */
import type { ValueKind } from '../format/values';
import type { AgentParameter, AgentSchema } from '../../../../../core/platform/service/agent';
import type { Box } from '../format/report';

export type Doc = string;
export type Args = Readonly<Record<string, unknown>>;
export const TYPES = ['text', 'number', 'date', 'boolean'] as const satisfies readonly ValueKind[];
export const LEGENDS = ['none', 'top', 'right', 'bottom', 'left'] as const;
export const SIDES = ['left', 'center', 'right'] as const;
export const text = (description: string, maxLength = 2000): AgentParameter => ({
  type: 'string',
  maxLength,
  description,
});
export const size = (description: string): AgentParameter => ({
  type: 'number',
  minimum: 0,
  maximum: 5000,
  description,
});

export const ITEM = text('An item, by its key or its name as read_report lists it.', 200);
export const ITEMS: AgentParameter = {
  type: 'array',
  items: { type: 'string', maxLength: 200 },
  minItems: 1,
  maxItems: 500,
  description: 'Items, by their keys or names as read_report lists them.',
};
export const PLACE = {
  x: size('Its left side in points from the left margin (72 points are an inch); where not given, 0.'),
  y: size('Its top in points from the top of its section; where not given, below what is there.'),
  width: size('How wide it is, in points.'),
  height: size('How high it is, in points.'),
  section: text('The section to put it on, by its key as read_report lists it; the main one where not given.', 200),
} as const satisfies Readonly<Record<string, AgentParameter>>;
export const EXPRESSION: AgentSchema = { type: 'string', maxLength: 4000 };

export const saidOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));
/* One of a few words an argument may be. */
export function choiceArg<T extends string>(args: Args, name: string, among: readonly T[]): T | undefined {
  if (args[name] === undefined || args[name] === null) {
    return undefined;
  }
  const found = among.find(one => one === args[name]);
  if (!found) {
    throw new Error(`${name} is one of ${among.join(', ')}.`);
  }
  return found;
}
/* a text that may be empty, which takes away what was said */
export const saidArg = (args: Args, name: string): string | undefined => {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new Error(`${name} is a text.`);
  }
  return value;
};
export const flagArg = (args: Args, name: string): boolean | undefined => {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== 'boolean') {
    throw new Error(`${name} is true or false.`);
  }
  return value;
};
export const entriesArg = (args: Args, name: string): Args[] | undefined => {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (!Array.isArray(value) || value.some(one => typeof one !== 'object' || one === null)) {
    throw new Error(`${name} is a list of objects.`);
  }
  return value as Args[];
};
export const round = (value: number): number => Math.round(value * 10) / 10;
export const boxSaid = (box: Box): string =>
  `at (${round(box.x)}, ${round(box.y)}), ${round(box.width)} × ${round(box.height)}`;
export const given = <T extends object>(values: { [K in keyof T]: T[K] | undefined }): Partial<T> =>
  Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined)) as Partial<T>;

/* no more items and rows than this are said at once */
export const MOST = 250;
export const MOST_ROWS = 200;
