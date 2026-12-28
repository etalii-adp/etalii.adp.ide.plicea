/* What is read of a program by following it (follow.ts) once for every choice it makes: which objects are made under
   which of them, and what each is given, as the diagram keeps it (analysis.ts). A choice is one only where it changes
   that, and only with the values the source names; a value the program ends with an error on is none. */
import type { Picked, TypeAt } from './follow';
import type { Analysis, Chosen, Given, Registration, Root, Switch, Take, TypeRead } from './analysis';
import type { ProgramSeen } from './program';
import { Run, type Words } from './follow/run';
import { type Fact, MOST, PROGRAM, wayOf } from './choices/way-of';
import { leading, nth, present } from '../../../../core/platform/present';

/* ---- together ------------------------------------------------------------------------------------------------------- */

/* the picks something is so in, as conditions: each of them a way in which it is so */
function conditionsOf(
  so: ReadonlySet<number>,
  within: readonly number[],
  picks: readonly Picked[],
  switches: readonly Switch[],
): Chosen[][] {
  const inside = within.filter(one => so.has(one));
  if (!inside.length) {
    return [];
  }
  const valuesOf = (of: Switch, at: readonly number[]): string[] =>
    of.values.map(one => one.id).filter(value => at.some(one => nth(picks, one)[of.id] === value));
  const told = switches.flatMap((one): Chosen[] => {
    const values = valuesOf(one, inside);
    return values.length === valuesOf(one, within).length ? [] : [{ switch: one.id, values }];
  });
  const covered = within.filter(at =>
    told.every(one => one.values.includes(present(nth(picks, at)[one.switch], 'picks[at][one.switch]'))),
  );
  if (covered.length === inside.length) {
    return [told];
  }
  const split = switches.find(one => valuesOf(one, within).length > 1);
  if (!split) {
    return [[]];
  }
  const ways = new Map<string, { values: string[]; way: Chosen[] }>();
  for (const value of valuesOf(split, within)) {
    const at = within.filter(one => nth(picks, one)[split.id] === value);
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
        const there = nth(switches, held);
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
    const [last] = leading(shownOf.slice(-1), 1);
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
  const under = (so: ReadonlySet<number>, within = every): Array<{ when?: Chosen[] }> =>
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
        ...(name in held ? (present(held[name], 'held[name]').ways ?? [present(held[name], 'held[name]')]) : []),
        ...own,
      ];
      gives.set(of, { ...held, [name]: ways.length === 1 && !nth(ways, 0).when ? given : { ways } });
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
