/* A prompt queue as its designer reads it from the text of its file, and every change of it as a splice of that text
   (etalii.adp spec 111, contracts/prompt-queue-file.md). The text is read as lines: the header, everything before the
   line `## Prompts`, with its title and its fields, and the list after it, with its entries and its notes. A change
   writes only the lines of what changed, and every other byte of the file stays as it was (FR-009). What Copy puts on
   the clipboard is here too (section 5), so that all of it is worked out without a page. */
import { nth, present } from '../../../../../core/platform/present';

export type EntryState = 'prepared' | 'processing' | 'processed';
export const STATES: readonly EntryState[] = ['prepared', 'processing', 'processed'];

/* one prompt of the queue: its lines are [from, to), its own lines [from, end) and the empty ones after them */
export interface Entry {
  readonly row: 'entry';
  /* its place among the entries, from 0 */
  readonly at: number;
  readonly state: EntryState;
  readonly type: string;
  readonly prompt: string;
  /* what follows the type on its first line other than (processing), kept as it is */
  readonly extra: string;
  readonly from: number;
  readonly end: number;
  readonly to: number;
  /* what a page knows the entry by while the file changes under it: its text, and how many before it have the same */
  readonly key: string;
}
/* a line of the list that is no entry, kept as it is and shown in its place */
export interface Note {
  readonly row: 'note';
  readonly text: string;
  readonly from: number;
  readonly to: number;
}
/* an item of the header's list: one of the three the designer knows, or another, which it keeps */
export interface Field {
  readonly name: string;
  readonly known: boolean;
  readonly value: string;
  readonly from: number;
  readonly to: number;
}
export interface Queue {
  readonly lines: readonly string[];
  /* whether the text ends with a line ending */
  readonly closed: boolean;
  readonly title: string;
  readonly titleAt: number;
  readonly fields: readonly Field[];
  /* the line `## Prompts`, or -1 where there is none */
  readonly listAt: number;
  readonly rows: ReadonlyArray<Entry | Note>;
  readonly entries: readonly Entry[];
}

/* the fields the designer shows and changes, by the names they are written with */
export const FIELDS = ['Description', 'Target', 'Preamble'] as const;
export type FieldName = (typeof FIELDS)[number];

const LIST = /^## +Prompts[ \t]*$/;
const TITLE = /^# +(?! )(.*)$/;
const ITEM = /^- \[([ xX])\](.*)$/;
const REST = /^(?:[ \t]+\*\*((?:[^*\\]|\\.)*)\*\*)?(?:[ \t]+(\(processing\)))?(.*)$/;
const FIELD = /^- ([A-Za-z][A-Za-z ]*?):(?:[ \t](.*))?$/;
const TOP_ITEM = /^[-*+] /;

/* a type as the file has it and as it is shown: \*, \\ and \_ are what they escape */
export const typeOf = (written: string): string => written.replace(/\\([\\*_])/g, '$1');
/* a type as it is written: on one line, with what Markdown would read as more than itself escaped (FR-013) */
export const writtenType = (type: string): string =>
  type
    .replace(/\r?\n/g, ' ')
    .trim()
    .replace(/[\\*_]/g, character => '\\' + character);

/* a line of a prompt or a field as it is shown: without the two spaces it is indented by */
const unindented = (line: string): string => line.replace(/^ {1,2}/, '');
const blank = (line: string): boolean => line.trim() === '';

/* A prompt queue read from its Markdown: the text around the list, and the prompts of the list with what each says
   of itself. */
export function readQueue(text: string): Queue {
  const closed = text.endsWith('\n');
  const lines = (closed ? text.slice(0, -1) : text).split('\n').map(line => line.replace(/\r$/, ''));
  if (text === '') {
    lines.length = 0;
  }
  const listAt = lines.findIndex(line => LIST.test(line));
  const headEnd = listAt < 0 ? lines.length : listAt;
  /* the header: its first heading of level 1 and the items of its list */
  let title = '';
  let titleAt = -1;
  const fields: Field[] = [];
  let next = 0;
  while (next < headEnd) {
    const i = next++;
    const line = nth(lines, i);
    const heading = TITLE.exec(line);
    if (heading && titleAt < 0) {
      title = nth(heading, 1).trimEnd();
      titleAt = i;
      continue;
    }
    const field = FIELD.exec(line);
    if (!field) {
      continue;
    }
    const values = [field[2] ?? ''];
    while (next < headEnd && nth(lines, next).startsWith('  ')) {
      values.push(unindented(nth(lines, next++)));
    }
    const named = FIELDS.find(one => one.toLowerCase() === nth(field, 1).trim().toLowerCase());
    fields.push({
      name: named ?? nth(field, 1),
      known: !!named,
      value: values.join('\n').trimEnd(),
      from: i,
      to: next,
    });
  }
  /* the list: each entry with the lines under it, and every other line that is not empty a note */
  const rows: Array<Entry | Note> = [];
  const entries: Entry[] = [];
  const seen = new Map<string, number>();
  if (listAt >= 0) {
    let i = listAt + 1;
    while (i < lines.length) {
      const line = nth(lines, i);
      const item = ITEM.exec(line);
      if (item) {
        let to = i + 1;
        while (to < lines.length && !ITEM.test(nth(lines, to)) && !TOP_ITEM.test(nth(lines, to))) {
          to++;
        }
        let end = to;
        while (end > i + 1 && blank(nth(lines, end - 1))) {
          end--;
        }
        const rest = present(REST.exec(nth(item, 2)), 'REST.exec(item[2])');
        const done = item[1] !== ' ';
        const processing = !done && !!rest[2];
        const extra = ((done && rest[2] ? rest[2] + ' ' : '') + rest[3]).trim();
        const type = typeOf(rest[1] ?? '');
        const prompt = lines
          .slice(i + 1, end)
          .map(unindented)
          .join('\n');
        const said = `${type}\n${prompt}`;
        const twin = seen.get(said) ?? 0;
        seen.set(said, twin + 1);
        const entry: Entry = {
          row: 'entry',
          at: entries.length,
          state: done ? 'processed' : processing ? 'processing' : 'prepared',
          type,
          prompt,
          extra,
          from: i,
          end,
          to,
          key: `${twin}:${said}`,
        };
        entries.push(entry);
        rows.push(entry);
        i = to;
      } else if (blank(line)) {
        i++;
      } else {
        rows.push({ row: 'note', text: line, from: i, to: i + 1 });
        i++;
      }
    }
  }
  return { lines, closed, title, titleAt, fields, listAt, rows, entries };
}

/* the text of a queue with lines [from, to) put in the place of others; a text whose end is written gets a line ending
   (the contract, section 4.3) */
const spliced = (queue: Queue, from: number, to: number, put: readonly string[]): string => {
  const lines = [...queue.lines.slice(0, from), ...put, ...queue.lines.slice(to)];
  const closed = queue.closed || to >= queue.lines.length;
  return lines.length ? lines.join('\n') + (closed ? '\n' : '') : '';
};
/* several splices at once, the last first, so that the places of the others stay where they were */
const splicedAll = (
  queue: Queue,
  splices: ReadonlyArray<{ from: number; to: number; put: readonly string[] }>,
): string => {
  const lines = [...queue.lines];
  let closed = queue.closed;
  for (const one of [...splices].sort((a, b) => b.from - a.from)) {
    if (one.to >= queue.lines.length) {
      closed = true;
    }
    lines.splice(one.from, one.to - one.from, ...one.put);
  }
  return lines.length ? lines.join('\n') + (closed ? '\n' : '') : '';
};

/* the lines of an entry as the designer writes them */
export const entryLines = (entry: { state: EntryState; type: string; prompt: string; extra?: string }): string[] => {
  const type = writtenType(entry.type);
  const first =
    `- [${entry.state === 'processed' ? 'x' : ' '}]` +
    (type ? ` **${type}**` : '') +
    (entry.state === 'processing' ? ' (processing)' : '') +
    (entry.extra ? ` ${entry.extra}` : '');
  const prompt = entry.prompt.replace(/\r\n?/g, '\n').trimEnd();
  return [first, ...(prompt ? prompt.split('\n').map(line => (line.trim() ? '  ' + line : '')) : [])];
};

export interface EntryChange {
  state?: EntryState;
  type?: string;
  prompt?: string;
}
/* an entry changed: only its own lines are written, and the empty ones after it stay */
export const changedEntry = (text: string, at: number, change: EntryChange): string =>
  changedEntries(text, [at], change);
/* several entries changed alike, as Set State does, as one text */
export function changedEntries(text: string, ats: readonly number[], change: EntryChange): string {
  const queue = readQueue(text);
  const splices = ats
    .map(at => queue.entries[at])
    .filter((entry): entry is Entry => !!entry)
    .map(entry => ({ from: entry.from, to: entry.end, put: entryLines({ ...entry, ...change }) }));
  return splices.length ? splicedAll(queue, splices) : text;
}

/* An entry added before the entry at `before`, or after the last one; a queue without the list gets it first (the
   contract, section 4.4). Answers the text and the place of the new entry. */
export function addedEntry(
  text: string,
  entry: { type?: string; prompt?: string; state?: EntryState } = {},
  before?: number,
): { text: string; at: number } {
  const queue = readQueue(text);
  const lines = entryLines({ state: entry.state ?? 'prepared', type: entry.type ?? '', prompt: entry.prompt ?? '' });
  if (queue.listAt < 0) {
    const head = [...queue.lines];
    while (head.length && blank(nth(head, head.length - 1))) {
      head.pop();
    }
    const put = [...(head.length ? [''] : []), '## Prompts', '', ...lines];
    return { text: spliced(queue, head.length, queue.lines.length, put), at: 0 };
  }
  const next = before === undefined ? undefined : queue.entries[before];
  if (next) {
    return { text: spliced(queue, next.from, next.from, lines), at: next.at };
  }
  /* after the last line that is not empty: the file's empty lines at its end stay at its end */
  let at = queue.lines.length;
  while (at > queue.listAt + 1 && blank(nth(queue.lines, at - 1))) {
    at--;
  }
  const put = at === queue.listAt + 1 ? ['', ...lines] : lines;
  return { text: spliced(queue, at, at, put), at: queue.entries.length };
}

/* entries taken out, with the empty lines after each */
export function removedEntries(text: string, ats: readonly number[]): string {
  const queue = readQueue(text);
  const splices = ats
    .map(at => queue.entries[at])
    .filter((entry): entry is Entry => !!entry)
    .map(entry => ({ from: entry.from, to: entry.end, put: [] as string[] }));
  return splices.length ? splicedAll(queue, splices) : text;
}

/* The entries written in another order: the n-th place of an entry gets the own lines of the entry `order` names
   there. What lies between the entries, empty lines and notes, stays where it is. */
export function reordered(text: string, order: readonly number[]): string {
  const queue = readQueue(text);
  if (order.length !== queue.entries.length || order.every((at, n) => at === n)) {
    return text;
  }
  const own = (one: Entry): string[] => queue.lines.slice(one.from, one.end);
  return splicedAll(
    queue,
    queue.entries.map((slot, n) => ({ from: slot.from, to: slot.end, put: own(nth(queue.entries, nth(order, n))) })),
  );
}
const orderOf = (queue: Queue): number[] => queue.entries.map(entry => entry.at);

/* Entries moved one place up or down, each as far as the next that is not moved lets it: a selection that is at the
   top or the bottom already stays. Answers the text and where the entries are now. */
export function movedEntries(text: string, ats: readonly number[], by: -1 | 1): { text: string; ats: number[] } {
  const queue = readQueue(text);
  const order = orderOf(queue);
  const moving = new Set(ats.filter(at => at >= 0 && at < order.length));
  const places = [...order.keys()];
  for (const place of by < 0 ? places : places.reverse()) {
    const next = place + by;
    if (!moving.has(nth(order, place)) || next < 0 || next >= order.length || moving.has(nth(order, next))) {
      continue;
    }
    [order[place], order[next]] = [nth(order, next), nth(order, place)];
  }
  return { text: reordered(text, order), ats: order.flatMap((at, n) => (moving.has(at) ? [n] : [])) };
}
/* an entry moved one place up or down */
export const movedEntry = (text: string, at: number, by: -1 | 1): string => movedEntries(text, [at], by).text;

/* Entries moved, in their order, before the entry at `before`, or after the last one, as a drag puts them. Answers the
   text and where the entries are now. */
export function movedBefore(text: string, ats: readonly number[], before?: number): { text: string; ats: number[] } {
  const queue = readQueue(text);
  const moving = new Set(ats.filter(at => at >= 0 && at < queue.entries.length));
  if (before !== undefined && moving.has(before)) {
    return { text, ats: [...moving].sort((a, b) => a - b) };
  }
  const rest = orderOf(queue).filter(at => !moving.has(at));
  const at = before === undefined ? rest.length : rest.indexOf(before);
  const order = [...rest.slice(0, at), ...[...moving].sort((a, b) => a - b), ...rest.slice(at)];
  return { text: reordered(text, order), ats: [...moving].map((_, n) => at + n) };
}

/* the value of a field, as the header has it, or nothing */
export const fieldOf = (queue: Queue, name: FieldName): string =>
  queue.fields.find(field => field.known && field.name === name)?.value ?? '';

/* A field changed: its lines are written again, or taken out where it is empty; a field that is not there is written
   after the last field, or after the title and what follows it in the header. */
export function changedField(text: string, name: FieldName, value: string): string {
  const queue = readQueue(text);
  const trimmed = value.replace(/\r\n?/g, '\n').trim();
  const [first, ...more] = trimmed.split('\n');
  const put = trimmed ? [`- ${name}: ${first}`, ...more.map(line => (line.trim() ? '  ' + line : ''))] : [];
  const field = queue.fields.find(one => one.known && one.name === name);
  if (field) {
    return field.value === trimmed ? text : spliced(queue, field.from, field.to, put);
  }
  if (!trimmed) {
    return text;
  }
  const last = queue.fields.at(-1);
  if (last) {
    return spliced(queue, last.to, last.to, put);
  }
  /* no field yet: after the title and the lines up to the first empty one after them (the legend), before the list */
  const headEnd = queue.listAt < 0 ? queue.lines.length : queue.listAt;
  let at = queue.titleAt + 1;
  while (at < headEnd && blank(nth(queue.lines, at))) {
    at++;
  }
  while (at < headEnd && nth(queue.lines, at).startsWith('<!--')) {
    while (at < headEnd && !nth(queue.lines, at).includes('-->')) {
      at++;
    }
    at++;
    while (at < headEnd && blank(nth(queue.lines, at))) {
      at++;
    }
  }
  if (at >= headEnd) {
    /* the header ends here: an empty line before the field where it has none, and one between it and the list */
    let end = headEnd;
    while (end > 0 && blank(nth(queue.lines, end - 1))) {
      end--;
    }
    return spliced(queue, end, headEnd, ['', ...put, ...(queue.listAt >= 0 ? [''] : [])]);
  }
  return spliced(queue, at, at, [...put, '']);
}

/* the title changed: the heading's line, or a heading after the envelope where there is none */
export function changedTitle(text: string, title: string): string {
  const queue = readQueue(text);
  const line = `# ${title.replace(/\r?\n/g, ' ').trim()}`;
  if (queue.titleAt >= 0) {
    return spliced(queue, queue.titleAt, queue.titleAt + 1, [line]);
  }
  const at = queue.lines[0]?.startsWith('<!--') ? 1 : 0;
  return spliced(queue, at, at, [line]);
}

/* What Copy puts on the clipboard (the contract, section 5): one entry's prompt as it is, and of several the preamble
   and each prompt that says something under its number and type, in the order of the queue. */
export function copiedText(queue: Queue, ats: readonly number[]): string {
  const chosen = [...new Set(ats)]
    .sort((a, b) => a - b)
    .map(at => queue.entries[at])
    .filter((entry): entry is Entry => !!entry);
  if (chosen.length === 1) {
    return nth(chosen, 0).prompt;
  }
  const said = chosen.filter(entry => entry.prompt.trim());
  const preamble = fieldOf(queue, 'Preamble');
  const parts = [
    ...(preamble ? [preamble] : []),
    ...said.map((entry, n) => `## ${n + 1}.${entry.type ? ' ' + entry.type : ''}\n\n${entry.prompt}`),
  ];
  return parts.length ? parts.join('\n\n') + '\n' : '';
}

/* the types the queue holds, each once, in the order they first come */
export const typesOf = (queue: Queue): string[] => [
  ...new Set(queue.entries.map(entry => entry.type).filter(type => type)),
];
