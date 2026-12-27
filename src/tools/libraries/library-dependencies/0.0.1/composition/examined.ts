/* What is wrong with how a program is put together: a service nobody registers, and two that need each other. */
import { type Analysis, type Life, type Switch, type Take, bare } from '../analysis';
import { type Card, type Composition, type Link, type Pick, composed, compositionsOf, rowOf } from '../composition';
import { nth } from '../../../../../core/platform/present';

/* ---- what goes wrong ------------------------------------------------------------------------------------------- */

export interface Problem {
  readonly severity: 'error' | 'warning' | 'info';
  readonly message: string;
  /* the card and the row it is about */
  readonly card?: string;
  readonly row?: number;
  readonly file?: string;
  readonly line?: number;
  /* the compositions it is in, by their place in the list; none of what is wrong in all of them alike */
  readonly at?: readonly number[];
}

/* how a language says how long something lives */
export type LifeWords = Readonly<Record<Life, string>>;

type Found = Omit<Problem, 'at'>;

function foundIn(
  { links, rows, used }: Composition,
  analysis: Analysis,
  cards: ReadonlyMap<string, Card>,
  words: LifeWords,
): Found[] {
  const found: Found[] = [];
  const from = new Map<string, Link[]>();
  for (const one of links) {
    from.set(one.from, [...(from.get(one.from) ?? []), one]);
  }
  const takeOf = (one: Link): Take | undefined => cards.get(one.from)?.takes[one.row];
  const at = (card: Card, take?: Take) => ({
    ...(card.type?.file ? { file: card.type.file } : {}),
    line: take?.line ?? card.type?.line ?? 0,
  });
  const byHand = !analysis.registrations.some(one => one.how !== 'made');
  const outside = analysis.notes.some(one => one.outside);
  for (const id of used) {
    const card = cards.get(id);
    if (!card) {
      continue;
    }
    card.takes.forEach((take, row) => {
      if (rows.get(rowOf(id, row)) === 'missing' && !byHand) {
        const what = `${bare(take.type)}${take.key === undefined ? '' : ` with the key "${take.key}"`}`;
        found.push({
          severity: outside ? 'info' : 'error',
          message: outside
            ? `${card.label} takes ${what}, and nothing in this code is registered for it: a package may do that`
            : `${card.label} takes ${what}, and nothing is registered for it`,
          card: id,
          row,
          ...at(card, take),
        });
      }
    });
    /* a class that lives longer than what it holds on to: itself, or through one that is made for it alone */
    if (card.life === 'singleton' && card.registrations.some(one => one.how !== 'made')) {
      const seen = new Set<string>([id]);
      const waiting = (from.get(id) ?? []).map(link => ({ link, first: link }));
      for (let next = waiting.shift(); next; next = waiting.shift()) {
        const { link, first } = next;
        const held = cards.get(link.to);
        if (!held || seen.has(held.id) || takeOf(link)?.by === 'asked') {
          continue;
        }
        seen.add(held.id);
        if (held.life === 'scoped') {
          const through = first.to === held.id ? '' : ` through ${cards.get(first.to)?.label ?? first.to}`;
          found.push({
            severity: 'warning',
            message: `${card.label} is ${words.singleton.toLowerCase()} and holds on to ${held.label}${through}, which is ${words.scoped.toLowerCase()}`,
            card: id,
            row: first.row,
            ...at(card, takeOf(first)),
          });
        } else if (held.life === 'transient') {
          waiting.push(...(from.get(held.id) ?? []).map(each => ({ link: each, first })));
        }
      }
    }
  }
  found.push(...circles(from, takeOf, cards, at));
  return found;
}

/* classes that need each other to be made: each circle once, from the first of it by name */
function circles(
  from: ReadonlyMap<string, readonly Link[]>,
  takeOf: (link: Link) => Take | undefined,
  cards: ReadonlyMap<string, Card>,
  at: (card: Card, take?: Take) => { file?: string; line: number },
): Found[] {
  const found: Found[] = [];
  const done = new Set<string>();
  const path: string[] = [];
  const visit = (id: string): void => {
    const on = path.indexOf(id);
    if (on >= 0) {
      const circle = path.slice(on);
      const first = nth(
        [...circle].sort((a, b) => a.localeCompare(b)),
        0,
      );
      const start = circle.indexOf(first);
      const round = [...circle.slice(start), ...circle.slice(0, start), first].map(one => cards.get(one)?.label ?? one);
      const card = cards.get(first);
      const next = circle[(start + 1) % circle.length];
      const link = from.get(first)?.find(one => one.to === next);
      if (card) {
        found.push({
          severity: 'error',
          message: `None of these can be made, since each needs the next: ${round.join(' → ')}`,
          card: first,
          ...(link ? { row: link.row } : {}),
          ...at(card, link && takeOf(link)),
        });
      }
      return;
    }
    if (done.has(id)) {
      return;
    }
    path.push(id);
    for (const link of from.get(id) ?? []) {
      if ((takeOf(link)?.by ?? 'constructor') === 'constructor') {
        visit(link.to);
      }
    }
    path.pop();
    done.add(id);
  };
  for (const id of from.keys()) {
    visit(id);
  }
  return found;
}

/** The compositions of a program, what each uses, and what goes wrong in which of them. */
export interface Compositions {
  readonly all: readonly Composition[];
  readonly problems: readonly Problem[];
}
/** Puts the program together under each choice, and looks for what goes wrong in any of them. */
export function examined(analysis: Analysis, cards: ReadonlyMap<string, Card>, words: LifeWords): Compositions {
  const all = compositionsOf(analysis.switches).map(pick => composed(analysis, cards, pick));
  const problems = new Map<string, { found: Found; at: number[] }>();
  all.forEach((one, index) => {
    for (const found of foundIn(one, analysis, cards, words)) {
      const held = problems.get(found.message);
      if (!held) {
        problems.set(found.message, { found, at: [index] });
      } else if (held.at.at(-1) !== index) {
        held.at.push(index);
      }
    }
  });
  const unknown = [...cards.values()].flatMap((card): Problem[] => {
    const one = card.registrations.find(each => each.life === 'unknown' && each.how !== 'made');
    return one
      ? [
          {
            severity: 'info',
            message: `How long ${card.label} lives cannot be read from the code`,
            card: card.id,
            ...(one.file ? { file: one.file } : {}),
            line: one.line ?? 0,
          },
        ]
      : [];
  });
  return {
    all,
    problems: [
      ...[...problems.values()].map(({ found, at }) => ({ ...found, ...(at.length === all.length ? {} : { at }) })),
      ...unknown,
      ...analysis.notes.map((one): Problem => ({
        severity: 'info',
        message: one.message.replace(/\.$/, ''),
        ...(one.file ? { file: one.file } : {}),
        line: one.line ?? 0,
      })),
    ],
  };
}

const list = (words: readonly string[], last: string): string =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} ${last} ${words.at(-1)}`;

/** Under which choices something is so that is not so in every composition, in words: "Storage is postgres". */
export function conditionsSaid(
  switches: readonly Switch[],
  compositions: ReadonlyArray<{ readonly pick: Pick }>,
  at: readonly number[],
): string {
  const picks = at.map(index => nth(compositions, index).pick);
  const parts = switches.flatMap(one => {
    const values = one.values.filter(value => picks.some(pick => pick[one.id] === value.id));
    return values.length && values.length < one.values.length
      ? [
          {
            said: `${one.label} is ${list(
              values.map(value => value.label),
              'or',
            )}`,
            count: values.length,
          },
        ]
      : [];
  });
  const whole = switches.reduce((count, one) => {
    const values = new Set(picks.map(pick => pick[one.id])).size;
    return count * Math.max(1, values);
  }, 1);
  /* the switches by themselves say it only where every choice of those values has it */
  return parts.length && whole === picks.length
    ? `when ${list(
        parts.map(part => part.said),
        'and',
      )}`
    : `in ${picks.length} of the ${compositions.length} compositions`;
}

/** A problem as the Problems say it: what is wrong, under which choices, and where in the source. */
export function problemSaid(problem: Problem, analysis: Analysis, compositions: Compositions): string {
  const where = problem.at ? `, ${conditionsSaid(analysis.switches, compositions.all, problem.at)}` : '';
  const place = problem.file ? ` (${problem.file}${problem.line ? `, line ${problem.line}` : ''})` : '';
  return `${problem.message}${where}${place}.`;
}
