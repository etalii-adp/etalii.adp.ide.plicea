/* The color schemes of a language as its setting keeps them, one text: which scheme the texts have in the light theme
   and in the dark one, and the schemes a person made, changed or imported, each with what it says otherwise than the
   one it builds on. A scheme that comes with IntelliJ IDEA and was changed is kept under its own name and builds on
   itself as it came. The text can be of a project somebody else wrote, so each color of it is read as a color or not
   at all. */
import { bundled, BUNDLED, DEFAULTS, DARK_ROOT, LIGHT_ROOT, type Theme } from './bundled';
import { colorIn } from './icls';
import {
  EDITOR_COLOR_KEYS,
  EFFECTS,
  INHERITS,
  isDark,
  lineOf,
  type EditorColor,
  type Held,
  type Look,
  type Scheme,
} from './scheme';
import { joined } from '../../../../core/platform/texts/joined';

export interface Kept {
  readonly light: string;
  readonly dark: string;
  readonly schemes: readonly Scheme[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const textIn = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

function lookIn(value: Record<string, unknown>): Look {
  const fg = colorIn(textIn(value.fg));
  const bg = colorIn(textIn(value.bg));
  const effect = EFFECTS.find(one => one === value.effect);
  const effectColor = colorIn(textIn(value.effectColor));
  return {
    ...(fg ? { fg } : {}),
    ...(bg ? { bg } : {}),
    ...(value.bold === true ? { bold: true as const } : {}),
    ...(value.italic === true ? { italic: true as const } : {}),
    ...(effect && effectColor ? { effect, effectColor } : {}),
  };
}
function schemeIn(value: unknown): Scheme[] {
  const name = isRecord(value) ? textIn(value.name)?.trim() : undefined;
  if (!isRecord(value) || !name) {
    return [];
  }
  const colors: Partial<Record<EditorColor, string>> = {};
  const attributes: Record<string, Held> = {};
  for (const key of EDITOR_COLOR_KEYS) {
    const color = isRecord(value.colors) ? colorIn(textIn(value.colors[key])) : undefined;
    if (color) {
      colors[key] = color;
    }
  }
  for (const [key, held] of isRecord(value.attributes) ? Object.entries(value.attributes) : []) {
    if (held === INHERITS) {
      attributes[key] = INHERITS;
    } else if (isRecord(held)) {
      attributes[key] = lookIn(held);
    }
  }
  const parent = textIn(value.parent) ?? '';
  return [{ name, parent: bundled(parent) ? parent : LIGHT_ROOT, colors, attributes }];
}

/** What the text of the setting says; what it does not say, or cannot be read, is as IntelliJ IDEA has it. */
export function keptIn(text: unknown): Kept {
  let value: unknown;
  try {
    value = typeof text === 'string' && text ? JSON.parse(text) : {};
  } catch {
    value = {};
  }
  const said = isRecord(value) ? value : {};
  const schemes = (Array.isArray(said.schemes) ? said.schemes : []).flatMap(schemeIn);
  const chosen = (theme: Theme): string => {
    const name = textIn(said[theme]) ?? '';
    return bundled(name) || schemes.some(one => one.name === name) ? name : DEFAULTS[theme];
  };
  return { light: chosen('light'), dark: chosen('dark'), schemes };
}
/** The text of the setting, or nothing where all of it is as IntelliJ IDEA has it. */
export function keptText({ light, dark, schemes }: Kept): string | undefined {
  const said = {
    ...(light === DEFAULTS.light ? {} : { light }),
    ...(dark === DEFAULTS.dark ? {} : { dark }),
    ...(schemes.length ? { schemes } : {}),
  };
  return Object.keys(said).length ? JSON.stringify(said) : undefined;
}

/* the scheme of a name that is a person's own, a changed one that comes with IntelliJ IDEA included */
export const ownNamed = (kept: Kept, name: string): Scheme | undefined => kept.schemes.find(one => one.name === name);
/** The names of the schemes there are, those that come with IntelliJ IDEA first. */
export const namesIn = (kept: Kept): string[] => [
  ...new Set([...BUNDLED.map(one => one.name), ...kept.schemes.map(one => one.name)]),
];
/** A scheme by its name and those it builds on: what holds of its keys is asked of these (scheme.ts, resolve). */
export function lineNamed(kept: Kept, name: string): Scheme[] {
  const scheme = ownNamed(kept, name) ?? bundled(name) ?? bundled(LIGHT_ROOT);
  return scheme ? lineOf(scheme, bundled) : [];
}

/** A name no scheme has, made of one that may be taken. */
export function freeName(kept: Kept, name: string): string {
  const names = new Set(namesIn(kept));
  let free = name;
  for (let at = 2; names.has(free); at++) {
    free = `${name} ${at}`;
  }
  return free;
}

const withScheme = (kept: Kept, scheme: Scheme): Kept => ({
  ...kept,
  schemes: ownNamed(kept, scheme.name)
    ? kept.schemes.map(one => (one.name === scheme.name ? scheme : one))
    : [...kept.schemes, scheme],
});
/* a scheme to be changed: a person's own, or one that builds on what comes with IntelliJ IDEA */
const toChange = (kept: Kept, name: string): Scheme =>
  ownNamed(kept, name) ?? { name, parent: name, colors: {}, attributes: {} };

/** Says a key of a scheme otherwise. */
export function withAttribute(kept: Kept, name: string, key: string, held: Held): Kept {
  const scheme = toChange(kept, name);
  return withScheme(kept, { ...scheme, attributes: { ...scheme.attributes, [key]: held } });
}
/** Gives a scheme another color of those that are of no text. */
export function withColor(kept: Kept, name: string, key: EditorColor, color: string): Kept {
  const scheme = toChange(kept, name);
  return withScheme(kept, { ...scheme, colors: { ...scheme.colors, [key]: color } });
}
/** Copies a scheme under a name of its own. */
export function withCopy(kept: Kept, name: string): { kept: Kept; name: string } {
  const copy = freeName(kept, `${name === LIGHT_ROOT ? 'Classic Light' : name} copy`);
  return { kept: withScheme(kept, { ...toChange(kept, name), name: copy }), name: copy };
}
/** Calls a person's own scheme otherwise. */
export const withName = (kept: Kept, name: string, now: string): Kept => ({
  light: kept.light === name ? now : kept.light,
  dark: kept.dark === name ? now : kept.dark,
  schemes: kept.schemes.map(one => (one.name === name ? { ...one, name: now } : one)),
});
/** Takes a person's own scheme away; one that comes with IntelliJ IDEA is then as it came. */
export const without = (kept: Kept, name: string): Kept => ({
  light: kept.light === name && !bundled(name) ? DEFAULTS.light : kept.light,
  dark: kept.dark === name && !bundled(name) ? DEFAULTS.dark : kept.dark,
  schemes: kept.schemes.filter(one => one.name !== name),
});
/** Adds a scheme that was read from a file, and colors the texts of the theme it is made for with it. */
export function withImported(kept: Kept, read: Scheme): { kept: Kept; name: string } {
  const name = freeName(kept, read.name);
  const background = read.attributes.TEXT;
  const root =
    background && background !== INHERITS && background.bg && isDark([{ ...read, parent: LIGHT_ROOT }])
      ? DARK_ROOT
      : LIGHT_ROOT;
  const parent = read.parent && bundled(read.parent) ? read.parent : root;
  const added = withScheme(kept, { ...read, name, parent });
  return { kept: { ...added, [isDark(lineNamed(added, name)) ? 'dark' : 'light']: name }, name };
}

/** A scheme as a file is to hold it: all it and those it builds on say, down to the one IntelliJ IDEA finds by name. */
export function toExport(kept: Kept, name: string): Scheme {
  const line = lineNamed(kept, name);
  const root = line.some(one => one.name === DARK_ROOT) ? DARK_ROOT : LIGHT_ROOT;
  /* a changed Darcula builds on the one of that name, which is the one the file leaves out */
  const end = line.findIndex(one => one === bundled(root));
  const above = line.slice(0, end).reverse();
  const [scheme] = line;
  return {
    name:
      scheme && ownNamed(kept, name) && bundled(name)
        ? `${name} changed`
        : name === LIGHT_ROOT
          ? 'Classic Light'
          : name,
    parent: root,
    colors: joined(above.map(one => one.colors)),
    attributes: joined(above.map(one => one.attributes)),
  };
}
