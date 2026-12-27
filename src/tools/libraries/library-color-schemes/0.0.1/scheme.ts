/* A color scheme of the editor as IntelliJ IDEA has one: what each attribute key says of the text it colors, the few
   colors that are of no text (the caret, what is selected, the line numbers), and the scheme it builds on. What holds
   of a key is worked out as IntelliJ IDEA works it out (EditorColorsSchemeImpl, AbstractColorsScheme): what the scheme or one it builds on says
   of the key itself, else what they say of the key it falls back to, and of that one's, and else the default text. */
import { namesIn } from '../../../../core/platform/fields';
import { DEFAULT_FALLBACKS, type Fallbacks } from './defaults';

/* the effects of a text, by the number an .icls writes each as */
export const EFFECTS = ['boxed', 'underscored', 'underwaved', 'strikeout', 'bold', 'dotted'] as const;
export type Effect = (typeof EFFECTS)[number];

/* What a scheme says of a key. A color is written as six hexadecimal digits in lower case, or eight where it has a
   transparency, which come last. What is not said is as the default text has it. */
export interface Look {
  readonly fg?: string;
  readonly bg?: string;
  readonly bold?: true;
  readonly italic?: true;
  readonly effect?: Effect;
  readonly effectColor?: string;
}
/* a key a scheme gives no look of its own, though the scheme it builds on does: it looks as the key it falls back to */
export const INHERITS = 'inherits';
export type Held = Look | typeof INHERITS;

/* the colors of a scheme that are of no text, by their keys */
export const EDITOR_COLORS = {
  CARET_COLOR: 'Caret',
  SELECTION_BACKGROUND: 'Selected text, background',
  LINE_NUMBERS_COLOR: 'Line numbers',
} as const;
export type EditorColor = keyof typeof EDITOR_COLORS;
export const EDITOR_COLOR_KEYS = namesIn(EDITOR_COLORS);
/* the key of the default text, whose background is that of the editor */
export const TEXT = 'TEXT';

export interface Scheme {
  readonly name: string;
  /* the name of the scheme it builds on; only the two IntelliJ IDEA starts from build on none */
  readonly parent?: string;
  readonly colors: Readonly<Partial<Record<EditorColor, string>>>;
  readonly attributes: Readonly<Record<string, Held>>;
}

/* finds a scheme by its name */
export type SchemeNamed = (name: string) => Scheme | undefined;

/** A scheme and those it builds on, itself first. */
export function lineOf(scheme: Scheme, named: SchemeNamed): Scheme[] {
  const line = [scheme];
  for (let { parent } = scheme; parent;) {
    const next = named(parent);
    /* a scheme that builds on itself, as a file somebody wrote may say, ends there */
    if (!next || line.includes(next)) {
      break;
    }
    line.push(next);
    ({ parent } = next);
  }
  return line;
}

/* what a scheme or the nearest it builds on says of a key itself */
const saidOf = (line: readonly Scheme[], key: string): Held | undefined =>
  line.find(one => Object.hasOwn(one.attributes, key))?.attributes[key];

/** The key another falls back to, of a language's own keys or of those every language has. */
export const fallbackOf = (key: string, fallbacks: Fallbacks): string | undefined =>
  fallbacks[key] ?? DEFAULT_FALLBACKS[key];

/* what a key looks like: its look, and the key that says so where that is another */
export interface Resolved {
  readonly look: Look;
  readonly from?: string;
}
/** What holds of a key in a scheme, given with those it builds on (lineOf). */
export function resolve(line: readonly Scheme[], key: string, fallbacks: Fallbacks): Resolved {
  const own = saidOf(line, key);
  if (own && own !== INHERITS) {
    return { look: own };
  }
  const seen = new Set([key]);
  for (let at = fallbackOf(key, fallbacks); at && !seen.has(at); at = fallbackOf(at, fallbacks)) {
    seen.add(at);
    const said = saidOf(line, at);
    if (said && said !== INHERITS) {
      return { look: said, from: at };
    }
  }
  return { look: {}, from: TEXT };
}

/** A color of a scheme that is of no text, where it or one it builds on says it. */
export const editorColor = (line: readonly Scheme[], key: EditorColor): string | undefined =>
  line.find(one => one.colors[key])?.colors[key];

/** Whether a scheme is a dark one, by the background of its text. */
export function isDark(line: readonly Scheme[]): boolean {
  const { bg = 'ffffff' } = resolve(line, TEXT, {}).look;
  const [red = 0, green = 0, blue = 0] = [0, 2, 4].map(at => Number.parseInt(bg.slice(at, at + 2), 16));
  return red * 0.299 + green * 0.587 + blue * 0.114 < 128;
}

/** The keys a language's schemes have something to say of: its own, the ones they fall back to, and the default text. */
export function keysOf(own: Iterable<string>, fallbacks: Fallbacks): Set<string> {
  const keys = new Set([TEXT]);
  for (const key of own) {
    for (let at: string | undefined = key; at && !keys.has(at); at = fallbackOf(at, fallbacks)) {
      keys.add(at);
    }
  }
  return keys;
}
