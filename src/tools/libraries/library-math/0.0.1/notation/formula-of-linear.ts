/* Reads a formula that is written on one line, as LaTeX writes it. */
import { type Box, type Item, OPENS, box, emptyBox, token } from '../items-of';
import {
  ACCENT_MARK,
  CLOSING,
  FUNCTION_NAMES,
  LARGE,
  Reader,
  SIGN_NAMED,
  delimiter,
  styled,
  withScript,
} from './linear';
import { present } from '../../../../../core/platform/present';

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
