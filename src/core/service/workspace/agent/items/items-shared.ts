/* What the agent's functions for the items share. */
import { Refused } from '../../../../storage/backend';
import { iconLibrary } from '../../../../platform/kind/symbols';

/* how many icons find_icons answers at most */
export const MOST_ICONS = 40;

export const ITEM = { type: 'string', description: 'The id of the item, as list_items gives it.' } as const;

export const NAMES = (description: string) =>
  ({ type: 'array', items: { type: 'string' }, minItems: 1, description }) as const;

export type Args = Readonly<Record<string, unknown>>;

export const words = (args: Args, name: string): string => {
  const value = args[name];
  if (typeof value === 'string' && value.trim()) {
    return value.trim();
  }
  throw new Refused('invalid', `"${name}" is a text that is not empty.`);
};

/* a text that may be empty, which says something then; nothing where it was not given */
export const maybeEmpty = (args: Args, name: string): string | undefined => {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new Refused('invalid', `"${name}" is a text.`);
  }
  return value.trim();
};

export const list = (args: Args, name: string): string[] => {
  const value = args[name] ?? [];
  if (!Array.isArray(value) || !value.every((one): one is string => typeof one === 'string' && !!one.trim())) {
    throw new Refused('invalid', `"${name}" is a list of texts that are not empty.`);
  }
  return value.map(one => one.trim());
};

export const quoted = (names: readonly string[]): string => names.join(', ') || 'none';

/* the icons whose name, label or keywords hold every word asked for */
export function iconsFor(query: string): string[] {
  const asked = query.toLowerCase().split(/\s+/).filter(Boolean);
  return iconLibrary().groups.flatMap(([category, icons]) =>
    icons
      .filter(({ name, label, keywords }) => {
        const said = `${name} ${label} ${keywords} ${category}`.toLowerCase();
        return asked.every(word => said.includes(word));
      })
      .map(({ name, label }) => `- ${name} (${label}, ${category})`),
  );
}
