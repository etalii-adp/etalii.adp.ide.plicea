/* Three texts merged into one (FR-035): what both sides started from, yours and theirs. They are cut into what is the
   same in all three and the changes between; the result starts as what both started from, and each change is taken
   from a side or left out. Nothing here draws: the merge viewer shows it (merge.ts). */
import { compared } from './difference';
import { linesOf as endedLinesOf } from './lines';
import { nth, present } from '../../platform/present';

/* A part of the three texts: the same in all three, changed by yours alone, by theirs alone, by both alike, or by both
   differently, which is a conflict. Changes of both sides that touch are one conflict, as git has them. */
export type ChunkKind = 'same' | 'yours' | 'theirs' | 'both' | 'conflict';
export interface Chunk {
  readonly kind: ChunkKind;
  readonly base: readonly string[];
  readonly yours: readonly string[];
  readonly theirs: readonly string[];
}
export type Side = 'yours' | 'theirs';

/* the lines of a text; a text that ends with a line feed has no line after it, and a carriage return before a line
   feed is no part of a line */
export const linesOf = (text: string): string[] => {
  const all = text.split('\n').map(line => line.replace(/\r$/, ''));
  if (all.at(-1) === '') {
    all.pop();
  }
  return all;
};
const alike = (first: readonly string[], second: readonly string[]): boolean =>
  first.length === second.length && first.every((line, at) => line === second[at]);
/* which line of another text each line of the base is, where it is still there */
function kept(base: readonly string[], other: readonly string[]): Map<number, number> {
  const found = new Map<number, number>();
  let [from, to] = [0, 0];
  for (const line of compared(base, other)) {
    if (line.mark === ' ') {
      found.set(from++, to++);
    } else if (line.mark === '-') {
      from++;
    } else {
      to++;
    }
  }
  return found;
}

/* The chunks of a three-way merge: where both sides keep the base, and where yours, theirs or both changed it. */
export function chunksOf(base: readonly string[], yours: readonly string[], theirs: readonly string[]): Chunk[] {
  const [inYours, inTheirs] = [kept(base, yours), kept(base, theirs)];
  const chunks: Chunk[] = [];
  let same: string[] = [];
  const close = (): void => {
    if (same.length) {
      chunks.push({ kind: 'same', base: same, yours: same, theirs: same });
    }
    same = [];
  };
  let [b, y, t] = [0, 0, 0];
  while (b < base.length || y < yours.length || t < theirs.length) {
    /* a line of the base that both sides have at this very place is the same in all three */
    if (b < base.length && inYours.get(b) === y && inTheirs.get(b) === t) {
      same.push(nth(base, b));
      [b, y, t] = [b + 1, y + 1, t + 1];
      continue;
    }
    /* a change runs to the next line of the base both sides still have, or to the end */
    let to = b;
    while (to < base.length && !(inYours.has(to) && inTheirs.has(to))) {
      to++;
    }
    const [toYours, toTheirs] =
      to < base.length
        ? [present(inYours.get(to), 'inYours.get(to)'), present(inTheirs.get(to), 'inTheirs.get(to)')]
        : [yours.length, theirs.length];
    const part = { base: base.slice(b, to), yours: yours.slice(y, toYours), theirs: theirs.slice(t, toTheirs) };
    close();
    chunks.push({
      kind: alike(part.yours, part.base)
        ? 'theirs'
        : alike(part.theirs, part.base)
          ? 'yours'
          : alike(part.yours, part.theirs)
            ? 'both'
            : 'conflict',
      ...part,
    });
    [b, y, t] = [to, toYours, toTheirs];
  }
  close();
  return chunks;
}

/* what became of a side of a change: nothing yet, taken into the result, or left out */
type Taken = '' | 'applied' | 'ignored';
/* a change of a merge: a part that is not the same in all three, with what became of each side of it */
export interface Change {
  readonly at: number;
  yours: Taken;
  theirs: Taken;
}
/* A merge as it stands: the parts of the three texts, the lines of the result that stand for each part, and the
   changes. `noEnd` says that the result ends without a line feed. */
export interface Merging {
  readonly chunks: readonly Chunk[];
  parts: string[][];
  readonly changes: Change[];
  noEnd: boolean;
}
/* A three-way merge of three texts, as the merge window shows it: the parts that are the same and those that differ,
   with what is taken of each. */
export function merging(base: string, yours: string, theirs: string): Merging {
  const chunks = chunksOf(linesOf(base), linesOf(yours), linesOf(theirs));
  /* a text is typed into a part, so there is one even where all three are empty */
  if (!chunks.length) {
    chunks.push({ kind: 'same', base: [], yours: [], theirs: [] });
  }
  return {
    chunks,
    parts: chunks.map(chunk => [...chunk.base]),
    changes: chunks.flatMap((chunk, at) => (chunk.kind === 'same' ? [] : [{ at, yours: '', theirs: '' }])),
    noEnd: base !== '' && !base.endsWith('\n'),
  };
}
export const resultOf = (merge: Merging): string => {
  const lines = merge.parts.flat();
  return lines.join('\n') + (lines.length && !merge.noEnd ? '\n' : '');
};

/* Whether a side of a change still waits to be taken or left out. What one side alone changed waits on that side;
   what both changed alike waits on both until either is dealt with; a conflict waits on each side by itself. */
export function open(merge: Merging, change: Change, side: Side): boolean {
  const kind = nth(merge.chunks, change.at).kind;
  if (kind === 'yours' || kind === 'theirs') {
    return kind === side && !change[side];
  }
  if (kind === 'both') {
    return !change.yours && !change.theirs;
  }
  return !change[side];
}
/* how many changes still wait, and how many of them are conflicts */
export function waiting(merge: Merging): { changes: number; conflicts: number } {
  const waits = merge.changes.filter(change => open(merge, change, 'yours') || open(merge, change, 'theirs'));
  const conflicts = waits.filter(change => nth(merge.chunks, change.at).kind === 'conflict').length;
  return { changes: waits.length - conflicts, conflicts };
}
/* Takes a side of a change into the result: in the place of what was there, or, for a conflict whose other side was
   taken already, under it. */
export function take(merge: Merging, at: number, side: Side): void {
  const change = merge.changes[at];
  if (!change || !open(merge, change, side)) {
    return;
  }
  const chunk = nth(merge.chunks, change.at);
  const other: Side = side === 'yours' ? 'theirs' : 'yours';
  merge.parts[change.at] =
    chunk.kind === 'conflict' && change[other] === 'applied'
      ? [...nth(merge.parts, change.at), ...chunk[side]]
      : [...chunk[side]];
  change[side] = 'applied';
}
/* leaves a side of a change out of the result */
export function ignore(merge: Merging, at: number, side: Side): void {
  const change = merge.changes[at];
  if (change && open(merge, change, side)) {
    change[side] = 'ignored';
  }
}
/* takes every change that is no conflict: of one side, or of both */
export function applyAll(merge: Merging, which: Side | 'all'): void {
  merge.changes.forEach((change, at) => {
    const kind = nth(merge.chunks, change.at).kind;
    if (kind === 'conflict') {
      return;
    }
    const side: Side =
      kind === 'both' ? (which === 'theirs' ? 'theirs' : 'yours') : kind === 'theirs' ? 'theirs' : 'yours';
    if (which === 'all' || which === side) {
      take(merge, at, side);
    }
  });
}
/* The result as it was typed. A line that was typed belongs to the part of the line before it, and a line that is
   gone is gone from its part, so that a change taken afterwards goes where it belongs. */
export function typed(merge: Merging, text: string): void {
  const owner = merge.parts.flatMap((part, at) => part.map(() => at));
  const next: string[][] = merge.parts.map(() => []);
  let [line, last] = [0, 0];
  for (const one of compared(merge.parts.flat(), linesOf(text))) {
    if (one.mark !== '+') {
      last = nth(owner, line++);
    }
    if (one.mark !== '-') {
      nth(next, last).push(one.text);
    }
  }
  merge.parts = next;
  merge.noEnd = text !== '' && !text.endsWith('\n');
}

/* Three texts merged as git merges them when nobody is asked: what one side changed and the other did not is taken,
   what both changed alike is taken once, and where both changed the same or neighbouring lines differently, both are
   kept between conflict markers, each named. The result ends in a line break where both sides do. */
export function merged(
  base: string,
  ours: string,
  theirs: string,
  [our, their]: readonly [string, string] = ['ours', 'theirs'],
): { text: string; conflicted: boolean } {
  const chunks = chunksOf(endedLinesOf(base).lines, endedLinesOf(ours).lines, endedLinesOf(theirs).lines);
  const out: string[] = [];
  for (const chunk of chunks) {
    if (chunk.kind === 'conflict') {
      out.push(`<<<<<<< ${our}`, ...chunk.yours, '=======', ...chunk.theirs, `>>>>>>> ${their}`);
    } else {
      out.push(...(chunk.kind === 'theirs' ? chunk.theirs : chunk.yours));
    }
  }
  const ended = (ours === '' || ours.endsWith('\n')) && (theirs === '' || theirs.endsWith('\n'));
  return {
    text: out.length ? out.join('\n') + (ended ? '\n' : '') : '',
    conflicted: chunks.some(chunk => chunk.kind === 'conflict'),
  };
}
