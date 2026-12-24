/* How an SVG says what something looks like: declarations in a style attribute, rules in its style sheets, and
   attributes of their own (fill="red"), in that order of strength. Read here as far as an editor needs it: the
   declarations with where each is written, and the rules of a sheet with their selectors. Which rules hold for an
   element is said for the selectors drawing programs write (a class, an id, a name, and lists of them); a browser that
   draws the file reads them all. */
import { present } from '../../../../../core/platform/present';

/* a declaration, with the text it is written as */
export interface Declaration {
  readonly name: string;
  readonly value: string;
}
/** The declarations of a style, each as written; what is between quotes or parentheses holds no end of one. */
export function declarationsOf(style: string): Declaration[] {
  const parts: string[] = [];
  let part = '';
  let quote = '';
  let deep = 0;
  for (const character of style.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, ' ')) {
    if (quote) {
      quote = character === quote ? '' : quote;
    } else if (character === '"' || character === "'") {
      quote = character;
    } else if (character === '(') {
      deep++;
    } else if (character === ')') {
      deep = Math.max(0, deep - 1);
    } else if (character === ';' && !deep) {
      parts.push(part);
      part = '';
      continue;
    }
    part += character;
  }
  parts.push(part);
  return parts.flatMap(one => {
    const at = one.indexOf(':');
    const name = one.slice(0, at).trim();
    return at > 0 && name
      ? [{ name: name.startsWith('--') ? name : name.toLowerCase(), value: one.slice(at + 1).trim() }]
      : [];
  });
}
/** The value of a declaration without the !important after it. */
export const withoutImportant = (value: string): string => value.replace(/(?<!\s)\s*!important$/i, '');
/** A style with some declarations set, or taken away where they are null, and the others as they were. */
export function styleWith(style: string, set: Readonly<Record<string, string | null>>): string {
  const now = declarationsOf(style).filter(one => set[one.name] !== null);
  for (const [name, value] of Object.entries(set)) {
    if (value === null) {
      continue;
    }
    const at = now.map(one => one.name).lastIndexOf(name);
    if (at < 0) {
      now.push({ name, value });
    } else {
      now[at] = { name, value };
    }
  }
  return now.map(one => `${one.name}:${one.value}`).join(';');
}

export interface Rule {
  readonly selectors: readonly string[];
  readonly declarations: readonly Declaration[];
}
/** The rules of a style sheet that hold everywhere: an at-rule, as one for the printer or for dark screens, is none. */
export function rulesOf(sheet: string): Rule[] {
  const text = sheet.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, ' ').replace(/<!--|-->/g, ' ');
  const found: Rule[] = [];
  let at = 0;
  while (at < text.length) {
    const open = text.indexOf('{', at);
    const end = text.indexOf(';', at);
    const head = text.slice(at, open < 0 ? text.length : open).trim();
    if (head.startsWith('@') && end >= 0 && (open < 0 || end < open)) {
      at = end + 1;
      continue;
    }
    if (open < 0) {
      break;
    }
    let deep = 1;
    let close = open + 1;
    for (; close < text.length && deep; close++) {
      deep += text[close] === '{' ? 1 : text[close] === '}' ? -1 : 0;
    }
    if (!head.startsWith('@')) {
      found.push({
        selectors: head
          .split(',')
          .map(one => one.trim())
          .filter(Boolean),
        declarations: declarationsOf(text.slice(open + 1, deep ? close : close - 1)),
      });
    }
    at = close;
  }
  return found;
}

const SIMPLE = /^([\w-]+|\*)?((?:[.#][\w-]+)*)$/;
/* how strongly a selector of one element names it, and nothing where it does not */
function strengthOf(selector: string, local: string, id: string | undefined, classes: readonly string[]): number {
  const match = SIMPLE.exec(selector);
  if (!match || !selector) {
    return -1;
  }
  const name = match[1] ?? '*';
  if (name !== '*' && name !== local) {
    return -1;
  }
  let strength = name === '*' ? 0 : 1;
  for (const part of (match[2] ?? '').match(/[.#][\w-]+/g) ?? []) {
    if (part.startsWith('#') ? part.slice(1) !== id : !classes.includes(part.slice(1))) {
      return -1;
    }
    strength += part.startsWith('#') ? 10000 : 100;
  }
  return strength;
}
/** What the rules of a file's sheets say of a property of one element. */
export function ruledValue(
  rules: readonly Rule[],
  property: string,
  local: string,
  id: string | undefined,
  classes: readonly string[],
): string | undefined {
  let best = -1;
  let value: string | undefined;
  for (const rule of rules) {
    const said = rule.declarations.filter(one => one.name === property).at(-1);
    if (!said) {
      continue;
    }
    const strength = Math.max(...rule.selectors.map(one => strengthOf(one, local, id, classes)));
    if (strength >= 0 && strength >= best) {
      best = strength;
      value = withoutImportant(said.value);
    }
  }
  return value;
}

/* the names of colours a person meets most, as the page says them back */
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const FUNCTION =
  /^(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|var)\([^()"'<>;{}\\]*(?:\([^()"'<>;{}\\]*\)[^()"'<>;{}\\]*)?\)$/i;
/** Whether a text can be a colour or a paint of SVG: a hex colour, a name, a function of CSS, or a paint of the file. */
export const isPaint = (value: string): boolean =>
  HEX.test(value) || /^[a-z]+$/i.test(value) || FUNCTION.test(value) || /^url\(#[^)\s"'<>\\]+\)$/.test(value);

/** The class names of an element. */
export const classesOf = (value: string | undefined): string[] => (value ?? '').split(/\s+/).filter(Boolean);

/** A length as a number of the drawing's own units: a plain number, or one in a unit of a fixed size; none for one that
    depends on what it is in (%, em). */
const UNITS: Readonly<Record<string, number>> = {
  '': 1,
  px: 1,
  pt: 4 / 3,
  pc: 16,
  mm: 96 / 25.4,
  cm: 96 / 2.54,
  in: 96,
};
/* A length of SVG in user units, from its number and unit, or nothing where it is not a length. */
export function lengthOf(value: string | undefined): number | undefined {
  const match = /^\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)\s*(?:(px|pt|pc|mm|cm|in)\s*)?$/i.exec(value ?? '');
  return match ? Number(match[1]) * present(UNITS[(match[2] ?? '').toLowerCase()], 'the size of a unit') : undefined;
}
/** Whether a length is a plain number, which is written back as one. */
export const isPlain = (value: string | undefined): boolean =>
  value === undefined || /^\s*[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?\s*$/i.test(value);
