/* A formula as linear text (etalii.adp spec 121, FR-012, FR-021, FR-066a, R3): a subset of LaTeX that people and
   agents know, that most sources paste, and that Jupyter's Markdown cells hold. linearOf writes a formula as it;
   formulaOfLinear reads it back: fractions, roots, scripts, large operators with their limits, accents, fences, matrices
   and cases, functions and the signs of symbols.ts. A command it does not know is kept as its name, in red, so that
   nothing typed is lost. This is no grammar: it reads as a person types, sign by sign. */
import { COMMANDS, FUNCTIONS } from './symbols';
import { type Box, type Item, type Row, box, tableRows } from '../items-of';
import { isLarge, isLimit } from '../formula';
import { nth } from '../../../../../core/platform/present';

/* the commands of signs, by the sign, for writing: the first name a sign has */
const NAME_OF = new Map<string, string>();
const signNamed = new Map<string, { tag: 'mi' | 'mo' | 'mn'; text: string }>();
/** The signs, by the name of their command. */
export const SIGN_NAMED: ReadonlyMap<string, { tag: 'mi' | 'mo' | 'mn'; text: string }> = signNamed;
for (const command of COMMANDS) {
  if (command.made.kind !== 'sign') {
    continue;
  }
  if (!NAME_OF.has(command.made.text)) {
    NAME_OF.set(command.made.text, command.name);
  }
  signNamed.set(command.name, { tag: command.made.tag, text: command.made.text });
}
const ACCENTS: Readonly<Record<string, string>> = {
  '→': 'vec',
  '^': 'hat',
  '¯': 'bar',
  '‾': 'overline',
  '˙': 'dot',
  '¨': 'ddot',
  '~': 'tilde',
};
export const ACCENT_MARK: ReadonlyMap<string, string> = new Map(
  Object.entries(ACCENTS).map(([mark, name]) => [name, mark]),
);
export const LARGE: ReadonlyMap<string, { text: string; shape: 'underover' | 'subsup' }> = new Map<
  string,
  { text: string; shape: 'underover' | 'subsup' }
>([
  ['sum', { text: '∑', shape: 'underover' }],
  ['prod', { text: '∏', shape: 'underover' }],
  ['coprod', { text: '∐', shape: 'underover' }],
  ['bigcup', { text: '⋃', shape: 'underover' }],
  ['bigcap', { text: '⋂', shape: 'underover' }],
  ['int', { text: '∫', shape: 'subsup' }],
  ['iint', { text: '∬', shape: 'subsup' }],
  ['iiint', { text: '∭', shape: 'subsup' }],
  ['oint', { text: '∮', shape: 'subsup' }],
]);
const LARGE_NAME = new Map([...LARGE].map(([name, { text }]) => [text, name]));
export const FUNCTION_NAMES: ReadonlySet<string> = new Set<string>(FUNCTIONS);
const PLAIN_SIGNS: Readonly<Record<string, string>> = { '−': '-', '⋅': '\\cdot ', '{': '\\{', '}': '\\}' };

/* ------------------------------------------------------------------------------------------------- writing */

/* a slot as an argument: in braces unless it is one sign */
function argument(row: Row): string {
  const text = linearOf(row);
  return text.length === 1 ? text : `{${text}}`;
}

/** A formula as linear text. */
export function linearOf(row: Row): string {
  let text = '';
  for (const item of row) {
    const next = itemLinear(item);
    /* a command's name ends where a letter would go on: \alpha x, not \alphax */
    if (/\\[A-Za-z]+$/.test(text) && /^[A-Za-z]/.test(next)) {
      text += ' ';
    }
    /* a script of one sign before a letter or a digit: x^n i, not x^ni */
    else if (/[\^_][A-Za-z0-9]$/.test(text) && /^[A-Za-z0-9]/.test(next)) {
      text += ' ';
    }
    text += next;
  }
  return text;
}

function itemLinear(item: Item): string {
  if (item.kind === 'raw') {
    return `\\text{${item.name}}`;
  }
  if (item.kind === 'token') {
    if (item.tag === 'mtext') {
      return `\\text{${item.text}}`;
    }
    if (item.tag === 'mspace') {
      return '\\,';
    }
    if (item.tag === 'mi' && item.attributes.mathcolor === 'red' && item.text.startsWith('\\')) {
      return item.text;
    }
    if (item.tag === 'mi' && item.text.length > 1 && !NAME_OF.has(item.text)) {
      return FUNCTION_NAMES.has(item.text) ? `\\${item.text}` : `\\operatorname{${item.text}}`;
    }
    const name = NAME_OF.get(item.text);
    if (name) {
      return `\\${name}`;
    }
    return PLAIN_SIGNS[item.text] ?? item.text;
  }
  const [first = [], second = [], third = []] = item.slots;
  switch (item.shape) {
    case 'frac':
      return item.attributes.linethickness === '0'
        ? `\\binom{${linearOf(first)}}{${linearOf(second)}}`
        : `\\frac{${linearOf(first)}}{${linearOf(second)}}`;
    case 'sqrt':
      return `\\sqrt{${linearOf(first)}}`;
    case 'root':
      return `\\sqrt[${linearOf(second)}]{${linearOf(first)}}`;
    case 'sup':
      return `${baseLinear(first)}^${argument(second)}`;
    case 'sub':
      return `${baseLinear(first)}_${argument(second)}`;
    case 'subsup':
      return `${baseLinear(first)}_${argument(second)}^${argument(third)}`;
    case 'under':
      if (first.length === 1 && first[0]?.kind === 'token' && first[0].text === 'lim') {
        return `\\lim_${argument(second)}`;
      }
      if (item.attributes.accentunder === 'true') {
        return `\\underline{${linearOf(first)}}`;
      }
      return `\\underset{${linearOf(second)}}{${linearOf(first)}}`;
    case 'over': {
      const mark = second.length === 1 && second[0]?.kind === 'token' ? ACCENTS[second[0].text] : undefined;
      if (mark) {
        return `\\${mark}{${linearOf(first)}}`;
      }
      return `\\overset{${linearOf(second)}}{${linearOf(first)}}`;
    }
    case 'underover':
      return `${baseLinear(first)}_${argument(second)}^${argument(third)}`;
    case 'fence':
      return fenceLinear(item);
    case 'table':
      return `\\begin{matrix}${tableLinear(item)}\\end{matrix}`;
    case 'group':
      return linearOf(first);
  }
}

/* a base: a large operator by its name, else in braces where it is more than one sign */
function baseLinear(row: Row): string {
  const only = row[0];
  if (row.length === 1 && only?.kind === 'token' && LARGE_NAME.has(only.text)) {
    return `\\${LARGE_NAME.get(only.text)}`;
  }
  const text = linearOf(row);
  return row.length === 1 ? text : `{${text}}`;
}
const tableLinear = (table: Box): string =>
  tableRows(table)
    .map(cells => cells.map(linearOf).join(' & '))
    .join(' \\\\ ');

function fenceLinear(fence: Box): string {
  const body = fence.slots[0] ?? [];
  const only = body[0];
  if (body.length === 1 && only?.kind === 'box' && only.shape === 'table') {
    const env =
      fence.open === '('
        ? 'pmatrix'
        : fence.open === '['
          ? 'bmatrix'
          : fence.open === '|'
            ? 'vmatrix'
            : fence.open === '{' && !fence.close
              ? 'cases'
              : '';
    if (env) {
      return `\\begin{${env}}${tableLinear(only)}\\end{${env}}`;
    }
  }
  const open = fence.open ?? '';
  const close = fence.close ?? '';
  if (open === '(' && close === ')') {
    return `(${linearOf(body)})`;
  }
  if (open === '[' && close === ']') {
    return `[${linearOf(body)}]`;
  }
  if (open === '|' && close === '|') {
    return `|${linearOf(body)}|`;
  }
  const side = (sign: string): string =>
    sign ? (sign === '{' ? '\\{' : sign === '}' ? '\\}' : NAME_OF.has(sign) ? `\\${NAME_OF.get(sign)}` : sign) : '.';
  return `\\left${side(open)}${linearOf(body)}\\right${side(close)}`;
}

/* ------------------------------------------------------------------------------------------------- reading */

/* Reads a formula in linear notation character by character, passing over the blanks between its signs. */
export class Reader {
  at = 0;
  readonly text: string;

  constructor(text: string) {
    this.text = text;
  }
  get done(): boolean {
    this.blank();
    return this.at >= this.text.length;
  }
  blank(): void {
    while (this.at < this.text.length && /\s/.test(nth(this.text, this.at))) {
      this.at++;
    }
  }
  peek(): string {
    this.blank();
    return this.text[this.at] ?? '';
  }
  next(): string {
    this.blank();
    const character = String.fromCodePoint(this.text.codePointAt(this.at) ?? 0);
    this.at += character.length;
    return character;
  }
  /* a command's name after \, or the sign after it */
  name(): string {
    const found = /^[A-Za-z]+/.exec(this.text.slice(this.at));
    if (found) {
      this.at += found[0].length;
      return found[0];
    }
    return this.text[this.at++] ?? '';
  }
  /* what is in braces, read up to the closing one */
  raw(): string {
    if (this.peek() !== '{') {
      return this.next();
    }
    this.next();
    let depth = 1;
    const start = this.at;
    while (this.at < this.text.length) {
      const character = this.text[this.at++];
      if (character === '{') {
        depth++;
      }
      if (character === '}' && --depth === 0) {
        return this.text.slice(start, this.at - 1);
      }
    }
    return this.text.slice(start);
  }
}
export const CLOSING: ReadonlySet<string> = new Set([')', ']']);
/* What stands before a script, with the script on it. */
export function withScript(base: Item, kind: 'sup' | 'sub', script: Item[]): Item {
  if (base.kind === 'box' && isLarge(base)) {
    const slots = [...base.slots];
    slots[kind === 'sub' ? 1 : 2] = script;
    return { ...base, slots };
  }
  if (base.kind === 'box' && isLimit(base) && kind === 'sub') {
    return { ...base, slots: [nth(base.slots, 0), script] };
  }
  if (base.kind === 'box' && base.shape === 'sub' && kind === 'sup') {
    return box('subsup', [nth(base.slots, 0), nth(base.slots, 1), script], { attributes: base.attributes });
  }
  if (base.kind === 'box' && base.shape === 'sup' && kind === 'sub') {
    return box('subsup', [nth(base.slots, 0), script, nth(base.slots, 1)], { attributes: base.attributes });
  }
  return box(kind, [[base], script]);
}
/* Letters in a style of their own. */
export function styled(items: Item[], variant: string): Item[] {
  return items.map(item =>
    item.kind === 'token' && item.tag === 'mi'
      ? { ...item, attributes: { ...item.attributes, mathvariant: variant } }
      : item,
  );
}
/* the sign after \left or \right: . for none */
export function delimiter(reader: Reader): string {
  const character = reader.next();
  if (character !== '\\') {
    return character === '.' ? '' : character;
  }
  const name = reader.name();
  if (name === '{' || name === 'lbrace') {
    return '{';
  }
  if (name === '}' || name === 'rbrace') {
    return '}';
  }
  if (name === '|' || name === 'Vert') {
    return '‖';
  }
  if (name === 'langle') {
    return '⟨';
  }
  if (name === 'rangle') {
    return '⟩';
  }
  if (name === 'lfloor') {
    return '⌊';
  }
  if (name === 'rfloor') {
    return '⌋';
  }
  if (name === 'lceil') {
    return '⌈';
  }
  if (name === 'rceil') {
    return '⌉';
  }
  return name;
}
