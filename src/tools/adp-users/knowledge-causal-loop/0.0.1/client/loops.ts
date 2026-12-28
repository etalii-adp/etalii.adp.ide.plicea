/* What the arrows of a causal loop diagram make of it: the cycles they run in, which a loop can be said to be, and what
   is wrong with the diagram as it stands: a loop whose arrows no longer close it (an error), a loop whose arrows run
   against it or make it the other type than it says (a warning), and a variable nothing leads to or from (a warning).
   It is worked out anew from the document each time it is drawn, so it follows every arrow that is added or taken
   away, and every variable taken away with its arrows. Nothing here draws or changes a document. */
import type { DeepReadonly } from '../../../../../core/client/portal/tool/kit';
import type { CausalLoopDocument } from '../document';
import { nth } from '../../../../../core/platform/present';

type Doc = DeepReadonly<CausalLoopDocument>;

/* the most cycles that are looked for, so that a diagram dense with arrows still answers at once */
export const MOST_CYCLES = 200;

/* a cycle of the arrows: the places of its variables, in the order the arrows run, from the one first in the list */
export type Cycle = readonly number[];

/* Every cycle of the arrows that runs through no variable twice, up to MOST_CYCLES of them: each found once, from the
   variable of it that is first in the list, and in the order of their first variables, then of their lengths. */
export function cyclesOf(doc: Doc): Cycle[] {
  const next = doc.variables.map((_, at) =>
    [...new Set(doc.links.filter(link => link.from === at && doc.variables[link.to]).map(link => link.to))].sort(
      (a, b) => a - b,
    ),
  );
  const found: number[][] = [];
  for (let start = 0; start < doc.variables.length && found.length < MOST_CYCLES; start++) {
    const path = [start];
    const on = new Set(path);
    const walk = (at: number): void => {
      for (const to of nth(next, at)) {
        if (found.length >= MOST_CYCLES) {
          return;
        }
        if (to === start) {
          found.push([...path]);
        } else if (to > start && !on.has(to)) {
          path.push(to);
          on.add(to);
          walk(to);
          on.delete(to);
          path.pop();
        }
      }
    };
    walk(start);
  }
  return found.sort((a, b) => nth(a, 0) - nth(b, 0) || a.length - b.length);
}

/* the ids of a cycle's variables, as a loop keeps them; undefined where one of them has none */
export const idsOfCycle = (doc: Doc, cycle: Cycle): string[] | undefined => {
  const ids = cycle.map(at => doc.variables[at]?.id);
  return ids.every(id => !!id) ? (ids as string[]) : undefined;
};

/* the key of a cycle by the ids of its variables, the same from whichever of them it is read */
export function cycleKey(ids: readonly string[]): string {
  if (!ids.length) {
    return '';
  }
  let first = 0;
  ids.forEach((id, at) => {
    if (id < nth(ids, first)) {
      first = at;
    }
  });
  return [...ids.slice(first), ...ids.slice(0, first)].join(' ');
}

/* the name of a cycle, its variables in the order the arrows run, back to where it starts */
export const cycleName = (doc: Doc, cycle: Cycle): string =>
  [...cycle, nth(cycle, 0)].map(at => doc.variables[at]?.name ?? '?').join(' → ');

/* what a cycle is by its arrows: reinforcing on an even count of arrows that lower what they lead to, balancing on an
   odd one */
export const typeOfCycle = (doc: Doc, cycle: Cycle): 'R' | 'B' => {
  const lowers = cycle.filter(
    (at, i) => doc.links.find(link => link.from === at && link.to === cycle[(i + 1) % cycle.length])?.sign === '-',
  ).length;
  return lowers % 2 ? 'B' : 'R';
};

/* what is wrong with something in the diagram, and the element it is about */
export interface Finding {
  severity: 'error' | 'warning';
  element: string;
  message: string;
}

/* How a loop stands to the arrows: the places of the variables it runs through and the arrows from each to the next,
   or why it cannot be: none said, a variable that is gone, an arrow that is not there, or one that runs the other way. */
export interface LoopState {
  /* the places of its variables, where all of them are there */
  places?: number[];
  /* the arrows from each to the next, by their places, where every one is there and runs the loop's way */
  links?: number[];
  /* the arrows that run against the loop: from the next variable to the one before it */
  against: number[];
  finding?: Finding;
}

/* how many arrows of a loop lower what they lead to, in words */
const lowering = (count: number): string =>
  count === 0
    ? 'none of them lowers what it leads to'
    : count === 1
      ? 'one of them lowers what it leads to'
      : `${count} of them lower what they lead to`;

/* how one loop stands to the arrows of the diagram */
export function loopState(doc: Doc, at: number): LoopState {
  const loop = doc.loops[at];
  const element = `o.${at}`;
  const members = loop?.members;
  if (!loop || !members?.length) {
    return { against: [] };
  }
  const places = members.map(id => doc.variables.findIndex(variable => variable.id === id));
  if (places.some(place => place < 0)) {
    return {
      against: [],
      finding: {
        severity: 'error',
        element,
        message: `Loop ${loop.name} is broken: a variable it ran through was taken away.`,
      },
    };
  }
  const links: number[] = [];
  const against: number[] = [];
  const missing: string[] = [];
  places.forEach((from, i) => {
    const to = nth(places, (i + 1) % places.length);
    const along = doc.links.findIndex(link => link.from === from && link.to === to);
    if (along >= 0) {
      links.push(along);
      return;
    }
    const back = doc.links.findIndex(link => link.from === to && link.to === from);
    if (back >= 0) {
      against.push(back);
    } else {
      missing.push(`${nth(doc.variables, from).name} → ${nth(doc.variables, to).name}`);
    }
  });
  if (missing.length) {
    return {
      places,
      against,
      finding: {
        severity: 'error',
        element,
        message: `Loop ${loop.name} is broken: no relation leads ${missing.join(', ')}.`,
      },
    };
  }
  if (against.length) {
    return {
      places,
      against,
      finding: {
        severity: 'warning',
        element,
        message: `Loop ${loop.name}: ${against.length === 1 ? 'a relation runs' : `${against.length} relations run`} against the direction of the loop.`,
      },
    };
  }
  const type = typeOfCycle(doc, places);
  if (type !== loop.type) {
    return {
      places,
      links,
      against,
      finding: {
        severity: 'warning',
        element,
        message: `Loop ${loop.name} is marked ${loop.type === 'R' ? 'reinforcing' : 'balancing'}, but its relations make it ${type === 'R' ? 'reinforcing' : 'balancing'}: ${lowering(links.filter(link => doc.links[link]?.sign === '-').length)}.`,
      },
    };
  }
  return { places, links, against };
}

/* everything that is wrong with the diagram: its loops first, then the variables nothing leads to or from */
export function findingsOf(doc: Doc): Finding[] {
  const loops = doc.loops.flatMap((_, at) => loopState(doc, at).finding ?? []);
  const alone = doc.variables.flatMap((variable, at): Finding[] =>
    doc.links.some(link => (link.from === at || link.to === at) && link.from !== link.to)
      ? []
      : [
          {
            severity: 'warning',
            element: `v.${at}`,
            message: `${variable.name} is not connected to anything.`,
          },
        ],
  );
  return [...loops, ...alone];
}
