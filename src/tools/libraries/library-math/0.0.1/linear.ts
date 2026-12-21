/* A formula as linear text (etalii.adp spec 121, FR-012, FR-021, FR-066a, R3): a subset of LaTeX that people and
   agents know, that most sources paste, and that Jupyter's Markdown cells hold. linearOf writes a formula as it;
   formulaOfLinear reads it back: fractions, roots, scripts, large operators with their limits, accents, fences, matrices
   and cases, functions and the signs of symbols.ts. A command it does not know is kept as its name, in red, so that
   nothing typed is lost. This is no grammar: it reads as a person types, sign by sign. */
import { OPENS, box, emptyBox, isLarge, isLimit, token, tableRows, type Box, type Item, type Row } from './formula';
import { COMMANDS, FUNCTIONS } from './symbols';
import { present } from '../../../../core/platform/present';

/* the commands of signs, by the sign, for writing: the first name a sign has */
const NAME_OF = new Map<string, string>();
const SIGN_NAMED = new Map<string, { tag: 'mi' | 'mo' | 'mn'; text: string }>();
for (const command of COMMANDS) {
  if (command.made.kind !== 'sign') {
    continue;
  }
  if (!NAME_OF.has(command.made.text)) {
    NAME_OF.set(command.made.text, command.name);
  }
  SIGN_NAMED.set(command.name, { tag: command.made.tag, text: command.made.text });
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
const ACCENT_MARK = new Map(Object.entries(ACCENTS).map(([mark, name]) => [name, mark]));
const LARGE = new Map<string, { text: string; shape: 'underover' | 'subsup' }>([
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
const FUNCTION_NAMES = new Set<string>(FUNCTIONS);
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

class Reader {
  at = 0;
  constructor(readonly text: string) {}
  get done(): boolean {
    this.blank();
    return this.at >= this.text.length;
  }
  blank(): void {
    while (this.at < this.text.length && /\s/.test(this.text[this.at])) {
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

/** A formula from linear text. */
export function formulaOfLinear(text: string): Item[] {
  const reader = new Reader(text);
  return readRow(reader, () => false);
}

/* items up to where a stop says, with fences matched within the row */
function readRow(reader: Reader, stop: () => boolean): Item[] {
  let items: Item[] = [];
  while (!reader.done && !stop()) {
    const read = readAtom(reader, items);
    if (!read) {
      continue;
    }
    const last = read.at(-1);
    /* a closing sign closes its fence first, so that a script after it is the fence's: (a+b)^2 */
    if (
      read.length === 1 &&
      last?.kind === 'token' &&
      last.tag === 'mo' &&
      (last.text.startsWith('\\right') || CLOSING.has(last.text))
    ) {
      items = fenced([...items, last], false);
      items.push(...scripted(reader, [present(items.pop(), 'items.pop()')]));
      continue;
    }
    items.push(...scripted(reader, read));
  }
  return fenced(items);
}
const CLOSING = new Set([')', ']']);

/* an argument: in braces a row, else one atom */
function readArgument(reader: Reader): Item[] {
  if (reader.peek() === '{') {
    reader.next();
    const row = readRow(reader, () => reader.peek() === '}');
    if (reader.peek() === '}') {
      reader.next();
    }
    return row;
  }
  const atom = readAtom(reader, []);
  return atom ?? [];
}

/* the scripts after an atom: ^ and _ in either order */
function scripted(reader: Reader, items: Item[]): Item[] {
  if (!items.length) {
    return items;
  }
  let base = present(items.at(-1), 'items.at(-1)');
  const before = items.slice(0, -1);
  while (reader.peek() === '^' || reader.peek() === '_') {
    const kind = reader.next();
    const script = readArgument(reader);
    base = withScript(base, kind === '^' ? 'sup' : 'sub', script);
  }
  return [...before, base];
}
function withScript(base: Item, kind: 'sup' | 'sub', script: Item[]): Item {
  if (base.kind === 'box' && isLarge(base)) {
    const slots = [...base.slots];
    slots[kind === 'sub' ? 1 : 2] = script;
    return { ...base, slots };
  }
  if (base.kind === 'box' && isLimit(base) && kind === 'sub') {
    return { ...base, slots: [base.slots[0], script] };
  }
  if (base.kind === 'box' && base.shape === 'sub' && kind === 'sup') {
    return box('subsup', [base.slots[0], base.slots[1], script], { attributes: base.attributes });
  }
  if (base.kind === 'box' && base.shape === 'sup' && kind === 'sub') {
    return box('subsup', [base.slots[0], script, base.slots[1]], { attributes: base.attributes });
  }
  return box(kind, [[base], script]);
}

/* one atom: a sign, a number, a group in braces, or a command */
function readAtom(reader: Reader, before: Item[]): Item[] | undefined {
  const character = reader.next();
  if (/[0-9.]/.test(character)) {
    let number = character;
    while (/[0-9.]/.test(reader.text[reader.at] ?? '')) {
      number += reader.text[reader.at++];
    }
    return [token('mn', number)];
  }
  if (/\p{L}/u.test(character)) {
    return [token('mi', character)];
  }
  if (character === '{') {
    const row = readRow(reader, () => reader.peek() === '}');
    if (reader.peek() === '}') {
      reader.next();
    }
    return row;
  }
  if (character === '}') {
    return undefined;
  }
  if (character === '\\') {
    return readCommand(reader, before);
  }
  if (character === '-') {
    return [token('mo', '−')];
  }
  if (character === '*') {
    return [token('mo', '⋅')];
  }
  if (character === "'") {
    return [token('mo', '′')];
  }
  if (character === '&') {
    return [token('mo', '&')];
  }
  return [token('mo', character)];
}

function readCommand(reader: Reader, before: Item[]): Item[] | undefined {
  const name = reader.name();
  if (name === '\\') {
    return [token('mo', '\\\\')];
  }
  if (
    name === ',' ||
    name === ';' ||
    name === ':' ||
    name === '!' ||
    name === ' ' ||
    name === 'quad' ||
    name === 'qquad'
  ) {
    return [token('mspace', '', { width: name === 'quad' ? '1em' : name === 'qquad' ? '2em' : '0.2em' })];
  }
  if (name === '{' || name === '}' || name === '|' || name === '%' || name === '$' || name === '#') {
    return [token('mo', name === '|' ? '‖' : name)];
  }
  if (name === 'frac' || name === 'dfrac' || name === 'tfrac' || name === 'binom') {
    const top = readArgument(reader);
    const bottom = readArgument(reader);
    return [box('frac', [top, bottom], name === 'binom' ? { attributes: { linethickness: '0' } } : {})].map(one =>
      name === 'binom' ? box('fence', [[one]], { open: '(', close: ')' }) : one,
    );
  }
  if (name === 'sqrt') {
    if (reader.peek() === '[') {
      reader.next();
      const index = readRow(reader, () => reader.peek() === ']');
      if (reader.peek() === ']') {
        reader.next();
      }
      return [box('root', [readArgument(reader), index])];
    }
    return [box('sqrt', [readArgument(reader)])];
  }
  if (name === 'text' || name === 'mathrm' || name === 'textrm' || name === 'mbox') {
    return [token('mtext', reader.raw())];
  }
  if (name === 'operatorname') {
    return [token('mi', reader.raw(), {}, true)];
  }
  if (name === 'mathbf' || name === 'boldsymbol') {
    return styled(readArgument(reader), 'bold');
  }
  if (name === 'mathit') {
    return styled(readArgument(reader), 'italic');
  }
  if (name === 'mathbb') {
    return styled(readArgument(reader), 'double-struck');
  }
  if (name === 'mathcal') {
    return styled(readArgument(reader), 'script');
  }
  if (name === 'left') {
    return [token('mo', `\\left${delimiter(reader)}`)];
  }
  if (name === 'right') {
    return [token('mo', `\\right${delimiter(reader)}`)];
  }
  if (name === 'begin') {
    return [readEnvironment(reader, reader.raw())];
  }
  if (name === 'lim') {
    return [box('under', [[token('mi', 'lim')], []])];
  }
  if (name === 'underline') {
    return [box('under', [readArgument(reader), [token('mo', '_')]], { attributes: { accentunder: 'true' } })];
  }
  if (name === 'overset' || name === 'underset') {
    const mark = readArgument(reader);
    const base = readArgument(reader);
    return [box(name === 'overset' ? 'over' : 'under', [base, mark])];
  }
  const accent = ACCENT_MARK.get(name);
  if (accent) {
    return [box('over', [readArgument(reader), [token('mo', accent)]], { attributes: { accent: 'true' } })];
  }
  const large = LARGE.get(name);
  if (large) {
    return [
      box(large.shape, [
        [token('mo', large.text, large.shape === 'underover' ? { movablelimits: 'false' } : {})],
        [],
        [],
      ]),
    ];
  }
  if (FUNCTION_NAMES.has(name)) {
    return [token('mi', name, {}, true)];
  }
  const sign = SIGN_NAMED.get(name);
  if (sign) {
    return [token(sign.tag, sign.text)];
  }
  void before;
  return [token('mi', '\\' + name, { mathcolor: 'red' })];
}
function styled(items: Item[], variant: string): Item[] {
  return items.map(item =>
    item.kind === 'token' && item.tag === 'mi'
      ? { ...item, attributes: { ...item.attributes, mathvariant: variant } }
      : item,
  );
}
/* the sign after \left or \right: . for none */
function delimiter(reader: Reader): string {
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

/* \begin{matrix} … \end{matrix} and its kinds: cells by &, rows by \\ */
function readEnvironment(reader: Reader, kind: string): Item {
  const rows: Item[][][] = [[[]]];
  while (!reader.done) {
    const start = reader.at;
    if (reader.peek() === '\\' && reader.text.startsWith('\\end', reader.at)) {
      reader.at += 4;
      reader.raw();
      break;
    }
    if (reader.peek() === '&') {
      reader.next();
      present(rows.at(-1), 'rows.at(-1)').push([]);
      continue;
    }
    if (reader.peek() === '\\' && reader.text[reader.at + 1] === '\\') {
      reader.at += 2;
      rows.push([[]]);
      continue;
    }
    const atom = readAtom(
      reader,
      present(present(rows.at(-1), 'rows.at(-1)').at(-1), "present(rows.at(-1), 'rows.at(-1)').at(-1)"),
    );
    if (atom) {
      present(present(rows.at(-1), 'rows .at(-1)').at(-1), "present(rows .at(-1), 'rows .at(-1)') .at(-1)").push(
        ...scripted(reader, atom),
      );
    }
    if (reader.at === start) {
      reader.at++;
    }
  }
  const filled = rows.filter(row => row.some(cell => cell.length) || rows.length === 1);
  const columns = Math.max(1, ...filled.map(row => row.length));
  const slots: Item[][] = filled.flatMap(row => Array.from({ length: columns }, (_, at) => fenced(row[at] ?? [])));
  const table = box('table', slots, {
    columns,
    ...(kind === 'cases' || kind === 'aligned' || kind === 'align'
      ? { attributes: { columnalign: kind === 'cases' ? 'left left' : 'right left' } }
      : {}),
  });
  const open =
    kind === 'pmatrix'
      ? '('
      : kind === 'bmatrix'
        ? '['
        : kind === 'vmatrix'
          ? '|'
          : kind === 'Vmatrix'
            ? '‖'
            : kind === 'cases'
              ? '{'
              : '';
  if (!open) {
    return table;
  }
  return box('fence', [[table]], { open, close: kind === 'cases' ? '' : (OPENS[open] ?? open) });
}

/* the fences of a row: an opening sign and its closing one, or \left and \right, made into a fence */
function fenced(items: Item[], whole = true): Item[] {
  const out: Item[] = [];
  const opened: Array<{ at: number; open: string; left: boolean }> = [];
  for (const item of items) {
    if (item.kind === 'token' && item.tag === 'mo') {
      const left = item.text.startsWith('\\left');
      const right = item.text.startsWith('\\right');
      const sign = left ? item.text.slice(5) : right ? item.text.slice(6) : item.text;
      if (left || ((sign === '(' || sign === '[') && !right)) {
        opened.push({ at: out.length, open: sign, left });
        out.push(item);
        continue;
      }
      const match = opened.at(-1);
      if (match && (right || (!match.left && OPENS[match.open] === sign))) {
        opened.pop();
        const body = out.splice(match.at + 1);
        out.pop();
        out.push(box('fence', [body], { open: match.open, close: sign }));
        continue;
      }
      if (right) {
        out.push(token('mo', sign));
        continue;
      }
    }
    out.push(item);
  }
  /* what was opened and never closed stays the sign it is, once the whole row is read */
  if (!whole) {
    return out;
  }
  return out.map(item =>
    item.kind === 'token' && item.text.startsWith('\\left') ? token('mo', item.text.slice(5) || '.') : item,
  );
}

/** An empty fraction, for the paste of a / alone. */
export const emptyFraction = (): Box => emptyBox('frac');
