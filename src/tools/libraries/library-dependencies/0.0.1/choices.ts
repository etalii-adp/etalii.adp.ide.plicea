/* What is read of a program by following it (follow.ts) once for every choice it makes: which objects are made under
   which of them, and what each is given, as the diagram keeps it (analysis.ts). A choice is one only where it changes
   that, and only with the values the source names; a value the program ends with an error on is none. */
import { present } from '../../../../core/platform/present';
import type { Analysis, Condition, Given, Registration, Root, Switch, Take, TypeRead } from './analysis';
import {
  NO,
  objectsIn,
  OTHER,
  Run,
  takenIn,
  uncapped,
  type Made,
  type Met,
  type Picked,
  type TypeAt,
  type Words,
} from './follow';
import type { ProgramSeen, Start } from './program';

const inOrder = (a: string, b: string): number => (a < b ? -1 : Number(a > b));

/* ---- what a run says ---------------------------------------------------------------------------------------------- */

const PROGRAM = 'Program';
/* one thing that is so in a run: that something is registered, or that a type takes something */
interface Fact {
  readonly registration?: Registration;
  readonly take?: { readonly of: string; readonly take: Take };
  readonly give?: { readonly of: string; readonly name: string; readonly given: Given };
  readonly root?: Root;
}
interface Said {
  readonly facts: ReadonlyMap<string, Fact>;
  readonly types: ReadonlyMap<string, TypeAt>;
  readonly failed: boolean;
  readonly met: ReadonlyMap<string, Met>;
}

/* the objects the diagram is of: what is given another object, given to one, or makes one of its own */
function shown(objects: readonly Made[]): Set<Made> {
  const owners = new Set(objects.map(one => one.owner));
  const counts = (one: Made): boolean => {
    const given = [...one.gives.values()].some(each =>
      objectsIn(each.value).some(object => !one.at.type.data || !object.at.type.data),
    );
    return one.at.type.data ? given : given || one.handed || owners.has(one);
  };
  return new Set(objects.filter(one => !one.contained && counts(one)));
}

function factsOf(run: Run, start: string | undefined): Said {
  const facts = new Map<string, Fact>();
  const types = new Map<string, TypeAt>();
  const all = new Map(run.allTypes().map(one => [one.id, one]));
  const add = (fact: Fact): void => void facts.set(JSON.stringify(fact), fact);
  const takes = (of: string, take: Take): void => {
    const type = all.get(take.type);
    if (type && !type.type.data) {
      types.set(type.id, type);
    }
    add({ take: { of, take } });
  };
  const cards = shown(run.objects);
  const byType = new Map<string, Made[]>();
  for (const one of cards) {
    byType.set(one.at.id, [...(byType.get(one.at.id) ?? []), one]);
  }
  for (const [id, made] of byType) {
    const [first] = made;
    types.set(id, first.at);
    const gives = new Map<string, Set<string>>();
    const give = (name: string, objects: readonly Made[]): void => {
      const to = objects.filter(one => cards.has(one)).map(one => one.at.id);
      if (to.length) {
        gives.set(name, new Set([...(gives.get(name) ?? []), ...to]));
      }
    };
    for (const one of made) {
      for (const [name, { value, take }] of one.gives) {
        const objects = takenIn(take, value);
        const { value: plain, given, ...rest } = take;
        const [object, ...others] = objects.filter(each => cards.has(each));
        /* what the source does not say the type of is of the type of what it is given */
        const named = all.has(take.type) || /^[\w$.:]+$/.test(take.type.replace(/^unknown$/, '?'));
        takes(id, object ? { ...rest, ...(named || others.length ? {} : { type: object.at.id }) } : take);
        give(name, objects);
      }
      /* what it makes itself, by the field it keeps it in */
      for (const own of cards) {
        if (own.owner === one && ![...one.gives.values()].some(each => objectsIn(each.value).includes(own))) {
          const into = [...cards].some(
            each => each !== one && [...each.gives.values()].some(given => objectsIn(given.value).includes(own)),
          );
          if (!into) {
            const [name] = [...one.fields].find(([, value]) => objectsIn(value).includes(own)) ?? [
              uncapped(own.at.type.name),
            ];
            takes(id, { name, type: own.at.id, by: 'made', line: own.place.line });
            give(name, [own]);
          }
        }
      }
    }
    const services = [...new Set(made.flatMap(one => [...one.as]))].filter(one => all.has(one) && one !== id);
    for (const one of services) {
      types.set(one, present(all.get(one), one));
    }
    for (const [name, to] of gives) {
      add({ give: { of: id, name, given: to.size === 1 ? { type: [...to][0] } : { all: [...to].sort(inOrder) } } });
    }
    const once = made.length === 1 && !first.often;
    for (const service of services.length ? services : [id]) {
      add({
        registration: {
          service,
          type: id,
          life: once ? 'singleton' : 'unknown',
          how: 'made',
          ...first.place,
        },
      });
    }
  }
  const program = [
    ...run.asked,
    ...[...cards]
      .filter(one => !one.owner && !one.handed)
      .map((one): Take => ({ name: uncapped(one.at.type.name), type: one.at.id, by: 'made', line: one.place.line })),
  ];
  const own = start ?? PROGRAM;
  for (const take of program) {
    takes(own, take);
  }
  if (program.length) {
    add({
      root: { type: own, note: run.asked.length ? 'Where the program begins' : 'Makes its objects itself' },
    });
  }
  for (const { service, key, type, life, how, same: as, gives, place } of run.registered) {
    if (type) {
      types.set(type.id, type);
      run.takesOf(type).forEach(take => {
        takes(type.id, take);
      });
    }
    const answers = all.get(service);
    if (answers) {
      types.set(service, answers);
    }
    add({
      registration: {
        service,
        ...(key === undefined ? {} : { key }),
        ...(type ? { type: type.id } : {}),
        life,
        how,
        ...(as === undefined ? {} : { same: as }),
        ...(gives ? { gives } : {}),
        ...place,
      },
    });
  }
  run.roots.forEach(root => {
    add({ root });
  });
  return { facts, types, failed: run.failed, met: run.met };
}

/* ---- the choices of a program --------------------------------------------------------------------------------------- */

/* how often a program is followed at most to find its choices, and how many of them are shown together */
const RUNS = 400;
const MOST = 256;

interface Choice extends Met {
  /* what each value comes to, under what was picked beside it; sound where the program does not fail by that already */
  readonly tried: Map<string, { readonly said: Said; readonly under: Picked; readonly sound: boolean }>;
}
interface Way {
  readonly start: Start;
  readonly choices: ReadonlyArray<Met & { readonly valid: readonly string[] }>;
  readonly say: (picked: Picked) => Said;
}
const same = (a: Said, b: Said): boolean =>
  a.facts.size === b.facts.size && [...a.facts.keys()].every(one => b.facts.has(one));

/* finds which choices of a program change what it is put together of */
function wayOf(start: Start, name: string | undefined, seen: ProgramSeen, words: Words): Way {
  const say = (picked: Picked): Said => factsOf(new Run(seen, words, picked).begin(start), name);
  const choices = new Map<string, Choice>();
  const waiting: Array<{ code: string; value: string; under: Picked; sound: boolean }> = [];
  const meet = (said: Said, under: Picked): void => {
    for (const one of said.met.values()) {
      const held = choices.get(one.code) ?? { ...one, tried: new Map() };
      choices.set(one.code, held);
      for (const [value, label] of one.values) {
        const queued = waiting.find(each => each.code === one.code && each.value === value);
        held.values.set(value, held.values.get(value) ?? label);
        if (queued) {
          if (!queued.sound && !said.failed) {
            Object.assign(queued, { under, sound: true });
          }
        } else if (!held.tried.has(value) || (!said.failed && !held.tried.get(value)?.sound)) {
          waiting.push({ code: one.code, value, under, sound: !said.failed });
        }
      }
    }
  };
  meet(say({}), {});
  for (let runs = 0, next = waiting.shift(); next && runs < RUNS; next = waiting.shift(), runs++) {
    const { [next.code]: _, ...under } = next.under;
    const picked = { ...under, [next.code]: next.value };
    const said = say(picked);
    present(choices.get(next.code), next.code).tried.set(next.value, { said, under, sound: next.sound });
    meet(said, picked);
  }
  const fixed: Record<string, string> = {};
  const kept: Array<Choice & { valid: string[] }> = [];
  for (const one of choices.values()) {
    const tried = [...one.values.keys()]
      .sort((a, b) => Number(a === OTHER) - Number(b === OTHER))
      .flatMap(value => {
        const held = one.tried.get(value);
        return held ? [{ value, ...held }] : [];
      });
    const right = tried.filter(each => !each.said.failed && each.said.facts.size > 0);
    const valid = right.length ? right : tried;
    const matters = valid.some(a =>
      valid.some(b => JSON.stringify(a.under) === JSON.stringify(b.under) && !same(a.said, b.said)),
    );
    if (matters) {
      kept.push({ ...one, valid: valid.map(each => each.value) });
    } else {
      const usual = valid.find(each => each.value === OTHER || each.value === NO) ?? valid[0];
      fixed[one.code] = usual.value;
    }
  }
  return {
    start,
    choices: kept.map(({ tried: _, ...one }) => one),
    say: picked => say({ ...fixed, ...picked }),
  };
}

/* ---- together ------------------------------------------------------------------------------------------------------- */

/* the picks something is so in, as conditions: each of them a way in which it is so */
function conditionsOf(
  so: ReadonlySet<number>,
  within: readonly number[],
  picks: readonly Picked[],
  switches: readonly Switch[],
): Condition[][] {
  const inside = within.filter(one => so.has(one));
  if (!inside.length) {
    return [];
  }
  const valuesOf = (of: Switch, at: readonly number[]): string[] =>
    of.values.map(one => one.id).filter(value => at.some(one => picks[one][of.id] === value));
  const told = switches.flatMap((one): Condition[] => {
    const values = valuesOf(one, inside);
    return values.length === valuesOf(one, within).length ? [] : [{ switch: one.id, values }];
  });
  const covered = within.filter(at => told.every(one => one.values.includes(picks[at][one.switch])));
  if (covered.length === inside.length) {
    return [told];
  }
  const split = switches.find(one => valuesOf(one, within).length > 1);
  if (!split) {
    return [[]];
  }
  const ways = new Map<string, { values: string[]; way: Condition[] }>();
  for (const value of valuesOf(split, within)) {
    const at = within.filter(one => picks[one][split.id] === value);
    for (const way of conditionsOf(
      so,
      at,
      picks,
      switches.filter(one => one !== split),
    )) {
      const key = JSON.stringify(way);
      const held = ways.get(key) ?? { values: [], way };
      held.values.push(value);
      ways.set(key, held);
    }
  }
  return [...ways.values()].map(({ values, way }) => [{ switch: split.id, values }, ...way]);
}

/* the switch of a program that begins in several places */
const BEGINS = 'Runs as';

/** What a program is put together of, for every choice it makes. With only, nothing but the types it lets through is
    what the diagram begins with: those of one file, or of a folder that is a part of a program. */
export function analysisBy(seen: ProgramSeen, words: Words, only?: (file: string) => boolean): Analysis {
  const several = seen.starts.length > 1;
  const ways = seen.starts
    .map(start => wayOf(start, several ? `${PROGRAM} ${start.label}` : undefined, seen, words))
    .filter(way => way.choices.length > 0 || way.say({}).facts.size > 0);
  const switches: Array<Switch & { readonly code: string }> = [];
  const ids = new Map<string, string>();
  for (const { choices } of ways) {
    for (const one of choices) {
      const held = switches.findIndex(each => ids.get(one.code) === each.id);
      const values = one.valid.map(value => ({ id: value, label: one.values.get(value) ?? value }));
      if (held >= 0) {
        const there = switches[held];
        const more = values.filter(value => !there.values.some(each => each.id === value.id));
        switches[held] = { ...there, values: [...there.values, ...more] };
      } else {
        const id = switches.some(each => each.id === one.said) ? one.code : one.said;
        ids.set(one.code, id);
        switches.push({ id, label: one.label, code: one.said, values, file: one.file, line: one.line });
      }
    }
  }
  const begins: Switch[] =
    ways.length > 1
      ? [
          {
            id: BEGINS,
            label: BEGINS,
            values: ways.map(({ start }) => ({ id: start.label, label: start.label })),
          },
        ]
      : [];
  const notes = seen.notes.map(one => ({ ...one }));
  let shownOf: Switch[] = [...begins, ...switches];
  while (shownOf.length > 1 && shownOf.reduce((count, one) => count * one.values.length, 1) > MOST) {
    const [last] = shownOf.slice(-1);
    notes.push({
      message: `The program makes more choices than are shown together: ${last.label} is left out`,
      ...(last.file === undefined ? {} : { file: last.file }),
      ...(last.line === undefined ? {} : { line: last.line }),
    });
    shownOf = shownOf.slice(0, -1);
  }
  const picks = shownOf.reduce<Array<Record<string, string>>>(
    (all, one) => all.flatMap(pick => one.values.map(value => ({ ...pick, [one.id]: value.id }))),
    [{}],
  );
  const codes = new Map([...ids].map(([code, id]) => [id, code]));
  const facts = new Map<string, { fact: Fact; at: Set<number> }>();
  const types = new Map<string, TypeAt>();
  picks.forEach((pick, at) => {
    const way = begins.length ? ways.find(one => one.start.label === pick[BEGINS]) : ways.at(0);
    const picked = Object.fromEntries(
      Object.entries(pick).flatMap(([id, value]) => (codes.has(id) ? [[present(codes.get(id), id), value]] : [])),
    );
    const said = way?.say(picked);
    said?.types.forEach((type, id) => types.set(id, type));
    said?.facts.forEach((fact, key) => {
      const held = facts.get(key) ?? { fact, at: new Set() };
      held.at.add(at);
      facts.set(key, held);
    });
  });
  const every = picks.map((_, at) => at);
  const under = (so: ReadonlySet<number>, within = every): Array<{ when?: Condition[] }> =>
    conditionsOf(so, within, picks, shownOf).map(when => (when.length ? { when } : {}));

  const all = [...facts.values()];
  const rootsOf = all.flatMap(({ fact, at }) => {
    const { root } = fact;
    return root ? under(at).map(when => ({ ...root, ...when })) : [];
  });
  /* what a type takes counts where the type is, so that is no condition of its own */
  const takes = new Map<string, Take[]>();
  const where = new Map<string, Set<number>>();
  for (const { fact, at } of all) {
    const of = fact.take?.of ?? fact.registration?.type;
    if (of !== undefined) {
      where.set(of, new Set([...(where.get(of) ?? []), ...at]));
    }
  }
  for (const { fact, at } of all) {
    if (fact.take) {
      const { of, take } = fact.take;
      const own = under(at, [...(where.get(of) ?? [])]).map(when => ({ ...take, ...when }));
      takes.set(of, [...(takes.get(of) ?? []), ...own]);
    }
  }
  const gives = new Map<string, Record<string, Given>>();
  for (const { fact, at } of all) {
    if (fact.give) {
      const { of, name, given } = fact.give;
      const own = under(at, [...(where.get(of) ?? [])]).map((when): NonNullable<Given['ways']>[number] => ({
        ...given,
        ...when,
      }));
      const held = gives.get(of) ?? {};
      const ways: Array<NonNullable<Given['ways']>[number]> = [
        ...(name in held ? (held[name].ways ?? [held[name]]) : []),
        ...own,
      ];
      gives.set(of, { ...held, [name]: ways.length === 1 && !ways[0].when ? given : { ways } });
    }
  }
  const registrations = all.flatMap(({ fact, at }): Registration[] => {
    const { registration } = fact;
    const given = registration?.how === 'made' ? gives.get(registration.type ?? '') : undefined;
    return registration
      ? under(at).map(when => ({ ...registration, ...(given ? { gives: given } : {}), ...when }))
      : [];
  });
  const run = new Run(seen, words, {});
  const read = (one: TypeAt): TypeRead => ({
    name: one.id,
    label: one.type.name,
    form: one.type.form,
    file: one.module.file,
    line: one.type.line ?? 0,
    takes: takes.get(one.id) ?? [],
  });
  const roots: Root[] = [];
  if (only) {
    for (const one of run.allTypes().filter(each => only(each.module.file))) {
      const taken = types.has(one.id) ? undefined : run.takesOf(one).filter(each => !each.value);
      const makes = !one.type.data && !['interface', 'enum', 'trait', 'protocol'].includes(one.type.form);
      if (makes && (takes.has(one.id) || taken?.length)) {
        types.set(one.id, one);
        takes.set(one.id, takes.get(one.id) ?? run.takesOf(one));
        roots.push({ type: one.id, note: '' });
      }
    }
    /* what they take by an interface is told by its name as well */
    for (const one of run.allTypes()) {
      if (roots.some(root => takes.get(root.type)?.some(take => take.type === one.id)) && !one.type.data) {
        types.set(one.id, one);
      }
    }
  } else {
    roots.push(...rootsOf);
  }
  const programs = [...new Set(roots.map(one => one.type))].filter(one => !types.has(one));
  return {
    files: seen.files,
    types: [
      ...programs.map((name): TypeRead => {
        const start = ways.find(one => name === PROGRAM || name === `${PROGRAM} ${one.start.label}`)?.start;
        const module = seen.modules.find(one => one.id === start?.module);
        return {
          name,
          label: PROGRAM,
          form: 'program',
          ...(module ? { file: module.file, line: 1 } : {}),
          takes: takes.get(name) ?? [],
        };
      }),
      ...[...types.values()].map(read),
    ],
    registrations: registrations.filter(one => !only || one.type === undefined || types.has(one.type)),
    roots,
    switches: shownOf,
    notes,
  };
}
