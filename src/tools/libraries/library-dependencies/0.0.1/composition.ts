/* What is made of a program that is put together one way: which card answers for what each class takes, from where the
   program begins, and what goes wrong there. A program with switches is one composition for every choice of their values
   (compositionsOf), and the diagram shows those a person left open together: two classes that are never used in one run
   are never linked, since what is linked is worked out of each composition by itself. */
import {
  bare,
  type Analysis,
  type Chosen,
  type Condition,
  type Given,
  type Life,
  type Registration,
  type Switch,
  type Take,
  type TypeRead,
} from './analysis';

/* the value chosen of each switch; one that is not in it is left open */
export type Pick = Readonly<Record<string, string>>;

export const holds = (when: readonly Condition[] | undefined, pick: Pick): boolean =>
  (when ?? []).every(one => {
    if ('any' in one) {
      return one.any.some(way => holds(way, pick));
    }
    const value = pick[one.switch];
    return value === undefined || one.values.includes(value);
  });

/* whether it holds whatever is chosen of the switches that are still open */
const certain = (when: readonly Condition[] | undefined, pick: Pick): boolean =>
  (when ?? []).every(one =>
    'any' in one ? one.any.some(way => certain(way, pick)) : one.values.includes(pick[one.switch] ?? ''),
  );

/* how many compositions are worked out at most: the switches after those stay open in all of them */
const MOST = 256;
/** Every composition of a program that a choice leaves open. */
export function compositionsOf(switches: readonly Switch[], pick: Pick = {}): Pick[] {
  let made: Pick[] = [{}];
  for (const one of switches) {
    const chosen = pick[one.id];
    const values = chosen === undefined ? one.values.map(value => value.id) : [chosen];
    if (made.length * values.length > MOST) {
      continue;
    }
    made = made.flatMap(so => values.map(value => ({ ...so, [one.id]: value })));
  }
  return made;
}

/* ---- the cards ------------------------------------------------------------------------------------------------ */

/* a service a card answers for */
export interface Cap {
  readonly service: string;
  readonly key?: string;
  readonly label: string;
  /* interface, abstract, or the class itself, which is no cap of its own */
  readonly form: string;
}
/** A class, or what a factory makes without saying which class it is. */
export interface Card {
  readonly id: string;
  readonly label: string;
  readonly form: string;
  readonly type?: TypeRead;
  /* none for one that was not registered, as the program itself */
  readonly life?: Life;
  readonly caps: readonly Cap[];
  readonly registrations: readonly Registration[];
  /* where the program begins with it, in a few words */
  readonly root?: string;
  readonly takes: readonly Take[];
}

/* the card of what is registered: its class, or what a factory makes where the source does not say of which class */
const cardOf = (one: Registration): string => one.type ?? `made:${one.service}`;

/** The cards of a program by their ids: every class that is registered, and those it begins with. */
export function cardsOf(analysis: Analysis): Map<string, Card> {
  const types = new Map(analysis.types.map(one => [one.name, one]));
  const label = (name: string): string => types.get(name)?.label ?? bare(name);
  const registered = new Map<string, Registration[]>();
  const add = (id: string, one?: Registration): void => {
    const held = registered.get(id) ?? [];
    if (one) {
      held.push(one);
    }
    registered.set(id, held);
  };
  analysis.roots.forEach(one => {
    add(one.type);
  });
  for (const one of analysis.registrations) {
    if (one.how !== 'removed' && one.same === undefined) {
      add(cardOf(one), one);
    }
    /* a class a factory makes for another one that nobody registered */
    for (const given of Object.values(one.gives ?? {})) {
      for (const each of [given, ...(given.ways ?? [])].flatMap(way => [way.type ?? [], way.all ?? []].flat())) {
        if (types.get(each)?.file) {
          add(each);
        }
      }
    }
  }
  const cards = new Map<string, Card>();
  for (const [id, own] of registered) {
    const type = types.get(id);
    const answers = [
      ...own,
      ...analysis.registrations.filter(one => one.same !== undefined && own.some(each => each.service === one.same)),
    ];
    const caps = new Map<string, Cap>();
    for (const { service, key } of answers) {
      if (service !== id && !isFramework(service)) {
        caps.set(`${service}|${key ?? ''}`, {
          service,
          ...(key === undefined ? {} : { key }),
          label: label(service),
          form: types.get(service)?.form ?? 'interface',
        });
      }
    }
    const root = analysis.roots.find(one => one.type === id);
    const lives = new Set(own.map(one => one.life));
    cards.set(id, {
      id,
      label: type?.label ?? (own.length ? label(own[0].service) : bare(id)),
      form: type?.form ?? 'unknown',
      ...(type ? { type } : {}),
      ...(own.length ? { life: lives.size === 1 ? own[0].life : 'unknown' } : {}),
      caps: [...caps.values()],
      registrations: own,
      ...(root ? { root: root.note ?? '' } : {}),
      takes: takesOf(type?.takes ?? []),
    });
  }
  return cards;
}
/* what only says that the framework runs it, and that no class asks for */
const isFramework = (service: string): boolean => /(?:^|\.)IHostedService$/.test(service);
/* the one switch something is taken under, where it is one */
const singleOf = ({ when }: Take): Chosen | undefined =>
  when?.length === 1 && 'switch' in when[0] ? when[0] : undefined;
/* one row for what is taken twice under other values of a switch, as by a program that makes a class in either branch */
function takesOf(takes: readonly Take[]): Take[] {
  const rows: Take[] = [];
  for (const one of takes) {
    const own = singleOf(one);
    const on = rows.findIndex(
      held =>
        held.name === one.name &&
        held.type === one.type &&
        held.key === one.key &&
        held.by === one.by &&
        own !== undefined &&
        singleOf(held)?.switch === own.switch,
    );
    const held = on < 0 ? undefined : singleOf(rows[on]);
    if (!held || !own) {
      rows.push(one);
    } else {
      const values = [...new Set([...held.values, ...own.values])];
      rows[on] = { ...one, when: [{ switch: held.switch, values }] };
    }
  }
  return rows;
}

/* ---- what answers --------------------------------------------------------------------------------------------- */

/* the registrations by what they are for, in the order of the source */
class Register {
  private readonly by = new Map<string, Registration[]>();
  constructor(analysis: Analysis) {
    for (const one of analysis.registrations) {
      const id = `${one.service}|${one.key ?? ''}`;
      this.by.set(id, [...(this.by.get(id) ?? []), one]);
    }
  }

  /* what counts of a service in a composition: all of it for a class that takes all, and else the last */
  of(
    service: string,
    key: string | undefined,
    many: boolean,
    pick: Pick,
    seen: readonly string[] = [],
  ): Registration[] {
    let there: Registration[] = [];
    for (const one of this.by.get(`${service}|${key ?? ''}`) ?? []) {
      if (!holds(one.when, pick)) {
        continue;
      }
      if (one.how === 'removed') {
        there = [];
      } else if (one.replaces) {
        there = [one];
      } else if (!one.try || !there.length) {
        there.push(one);
      }
    }
    /* where a switch is still open, each it chooses between counts, down to the last that always does */
    const always = there.reduce((last, one, at) => (certain(one.when, pick) ? at : last), -1);
    const counts = many ? there : there.slice(Math.max(always, 0));
    return counts.flatMap(one =>
      one.same === undefined
        ? [one]
        : seen.includes(one.same)
          ? []
          : this.of(one.same, undefined, false, pick, [...seen, service]),
    );
  }
}

/* what became of a thing that is taken: something answers for it, nothing does, the framework does, it is a value, or
   the source does not say */
export type RowState = 'answered' | 'missing' | 'given' | 'value' | 'unread';
export interface Link {
  readonly from: string;
  /* which of the things the card takes it is */
  readonly row: number;
  readonly to: string;
  readonly service: string;
  readonly key?: string;
}
/** One composition: the cards that are used in it, what leads to what, and what became of what each takes. */
export interface Composition {
  readonly pick: Pick;
  readonly used: ReadonlySet<string>;
  readonly links: readonly Link[];
  /* by card and row */
  readonly rows: ReadonlyMap<string, RowState>;
}
export const rowOf = (card: string, row: number): string => `${card}#${row}`;

function answered(
  take: Take,
  card: Card,
  given: Given | undefined,
  register: Register,
  cards: ReadonlyMap<string, Card>,
  pick: Pick,
): { state: RowState; to: Array<{ id: string; service: string; key?: string }> } {
  if (given?.all) {
    const to = given.all.filter(one => cards.has(one)).map(id => ({ id, service: take.type }));
    return { state: to.length ? 'answered' : 'given', to };
  }
  if (given?.type) {
    return cards.has(given.type)
      ? { state: 'answered', to: [{ id: given.type, service: take.type }] }
      : { state: 'given', to: [] };
  }
  const service = given?.service ?? take.type;
  const key = given?.service ? given.key : take.key;
  let found = register.of(service, key, !!take.many, pick);
  if (!found.length && take.open && !given) {
    found = register.of(take.open, key, !!take.many, pick);
  }
  if (found.length) {
    return {
      state: 'answered',
      to: found.map(one => ({ id: cardOf(one), service, ...(key === undefined ? {} : { key }) })),
    };
  }
  if (take.value) {
    return { state: 'value', to: [] };
  }
  if (take.given) {
    return { state: 'given', to: [] };
  }
  /* what is made by hand or by a factory is given what the source says, and not what a container has */
  const byHand = card.registrations.length > 0 && card.registrations.every(one => one.how !== 'type');
  return { state: take.optional || take.many || byHand ? 'unread' : 'missing', to: [] };
}

/** Works a composition out from where the program begins; without such a place, from everything that is registered.
    idle adds what is registered and never used, with what it takes. */
export function composed(analysis: Analysis, cards: ReadonlyMap<string, Card>, pick: Pick, idle = false): Composition {
  const register = new Register(analysis);
  const used = new Set<string>();
  const links: Link[] = [];
  const rows = new Map<string, RowState>();
  const active = (card: Card): Registration[] => card.registrations.filter(one => holds(one.when, pick));
  const waiting = analysis.roots.filter(one => holds(one.when, pick)).map(one => one.type);
  if (idle || !analysis.roots.length) {
    waiting.push(...[...cards.values()].filter(card => active(card).length).map(card => card.id));
  }
  for (let id = waiting.shift(); id !== undefined; id = waiting.shift()) {
    const card = cards.get(id);
    if (!card || used.has(id)) {
      continue;
    }
    used.add(id);
    const gives = Object.assign({}, ...active(card).map(one => one.gives ?? {})) as Record<string, Given | undefined>;
    card.takes.forEach((take, row) => {
      if (!holds(take.when, pick)) {
        return;
      }
      const held = gives[take.name];
      const given = held?.ways ? held.ways.find(one => holds(one.when, pick)) : held;
      const { state, to } = answered(take, card, given, register, cards, pick);
      rows.set(rowOf(card.id, row), state);
      for (const one of to) {
        links.push({
          from: card.id,
          row,
          to: one.id,
          service: one.service,
          ...(one.key === undefined ? {} : { key: one.key }),
        });
        waiting.push(one.id);
      }
    });
  }
  return { pick, used, links, rows };
}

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
      const first = [...circle].sort((a, b) => a.localeCompare(b))[0];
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
  const picks = at.map(index => compositions[index].pick);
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
