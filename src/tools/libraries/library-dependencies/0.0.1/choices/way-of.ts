/* Which way a program goes at a choice, by the facts that are known of it. */
import type { Given, Registration, Root, Take } from '../analysis';
import { type Made, type Met, NO, OTHER, type Picked, type TypeAt, objectsIn, takenIn, uncapped } from '../follow';
import { Run, type Words } from '../follow/run';
import { leading, nth, present } from '../../../../../core/platform/present';
import type { ProgramSeen, Start } from '../program';

const inOrder = (a: string, b: string): number => (a < b ? -1 : Number(a > b));

/* ---- what a run says ---------------------------------------------------------------------------------------------- */

export const PROGRAM = 'Program';
/* one thing that is so in a run: that something is registered, or that a type takes something */
export interface Fact {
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
    const [first] = leading(made, 1);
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
      add({
        give: { of: id, name, given: to.size === 1 ? { type: nth([...to], 0) } : { all: [...to].sort(inOrder) } },
      });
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
export const MOST = 256;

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
export function wayOf(start: Start, name: string | undefined, seen: ProgramSeen, words: Words): Way {
  const say = (picked: Picked): Said => factsOf(new Run(seen, words, picked).begin(start), name);
  const choices = new Map<string, Choice>();
  const waiting: Array<{ code: string; value: string; under: Picked; sound: boolean }> = [];
  const meet = (said: Said, under: Picked): void => {
    for (const one of said.met.values()) {
      const held: Choice = choices.get(one.code) ?? { ...one, tried: new Map() };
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
      const usual = valid.find(each => each.value === OTHER || each.value === NO) ?? nth(valid, 0);
      fixed[one.code] = usual.value;
    }
  }
  return {
    start,
    choices: kept.map(({ tried: _, ...one }) => one),
    say: picked => say({ ...fixed, ...picked }),
  };
}
