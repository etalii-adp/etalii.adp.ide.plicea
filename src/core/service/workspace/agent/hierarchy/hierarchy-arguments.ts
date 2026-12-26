/* The arguments of the agent that name a place in the hierarchy. */
import { Refused } from '../../../../storage/backend';

/* how deep list_items goes when nobody says, and at most; how many lines it answers at most */
export const DEPTH = 2;
export const DEEPEST = 8;
export const MOST_LINES = 300;

export const ITEM = (what: string) =>
  ({ type: 'string', description: `The id of ${what}, as list_items gives it.` }) as const;
export const LEVEL = ITEM('the project, area or group whose canvas it is');
export const ON_CANVAS = {
  type: 'string',
  description: 'An item on that canvas: its id, or its name where no other item of the canvas has it.',
} as const;

export const words = (args: Readonly<Record<string, unknown>>, name: string): string => {
  const value = args[name];
  if (typeof value === 'string' && value.trim()) {
    return value.trim();
  }
  throw new Refused('invalid', `"${name}" is a text that is not empty.`);
};
export const maybeWords = (args: Readonly<Record<string, unknown>>, name: string): string | undefined =>
  typeof args[name] === 'string' && (args[name] as string).trim() ? (args[name] as string).trim() : undefined;
export const whole = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : undefined;
