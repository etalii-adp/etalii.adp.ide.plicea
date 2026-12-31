/* What is worked out from the values of a path dependency graph: how much gravity there is at every step, which doors
   open against it, and where the main path goes. None of it is kept, and nothing here draws.

   What holds a path does so from its step on, for whoever comes past there. Two of them together hold more than one,
   but never more than all: each takes its share of what the others leave. A way that departs leaves that share of the
   gravity behind, and has to overcome it: against a way works the gravity where it begins, over the distance it
   departs. What it draws by itself, less that, is its margin. The main path begins where the strongest margin is, and
   takes the strongest at every step, as long as one opens. So nothing decides at the start but what draws most, and
   later on what departs least: another value anywhere can lead the path elsewhere. */
import type { DeepReadonly } from '../../../../../core/platform/shapes';
import type { PathDocument, PathWay } from '../document';
import { MOST } from '../disk/values';

type Graph = DeepReadonly<PathDocument>;
type Way = DeepReadonly<PathWay>;

/** What the values say of a door: the main path goes through it, it opens, it opens a little, or it stays shut. */
export type Verdict = 'main' | 'opens' | 'ajar' | 'shut';

export interface WayWorked {
  /* what works against it, from 0 to 100 */
  readonly against: number;
  readonly margin: number;
  readonly verdict: Verdict;
  /* the least pull it opens with, and with which the main path takes it; over 100 where no pull does */
  readonly opensAt: number;
  readonly mainAt: number;
}
/** Where the main path leaves what happened: at a step, by the way it takes there, or by none. */
export interface Turn {
  readonly step: string;
  readonly takes: string | null;
  readonly taken: string;
}
export interface Worked {
  /* the ways and the steps of the main path, in its order */
  readonly main: ReadonlySet<string>;
  readonly mainSteps: ReadonlySet<string>;
  /* the gravity at every step, from 0 to 100 */
  readonly gravity: ReadonlyMap<string, number>;
  readonly ways: ReadonlyMap<string, WayWorked>;
  /* the steps that some open door leads to, or that a path begins at */
  readonly reached: ReadonlySet<string>;
  readonly turn: Turn | null;
}

/* a door that needs at most this much more than its pull opens a little */
const NEARLY = 0.62;

/** The ways that count: between two steps of the graph, and not from a step to itself. */
export function waysOf(doc: Graph): readonly Way[] {
  const steps = new Set(doc.steps.map(step => step.id));
  return doc.ways.filter(way => way.from !== way.to && steps.has(way.from) && steps.has(way.to));
}
/** The steps a path begins at, by their ids: those no way leads to, and where every step has one, the first. */
export function startsOf(doc: Graph): string[] {
  const led = new Set(waysOf(doc).map(way => way.to));
  const starts = doc.steps.map(step => step.id).filter(id => !led.has(id));
  return starts.length ? starts : doc.steps.slice(0, 1).map(step => step.id);
}

/* the share of each thing that holds that came along to a step */
type Carried = ReadonlyMap<string, number>;

class Walk {
  readonly #doc: Graph;
  readonly #out = new Map<string, Way[]>();
  readonly #carried = new Map<string, Carried>();
  readonly main: string[] = [];
  readonly mainSteps: string[] = [];

  constructor(doc: Graph) {
    this.#doc = doc;
    for (const way of waysOf(doc)) {
      this.#out.set(way.from, [...(this.#out.get(way.from) ?? []), way]);
    }
    const starts = startsOf(doc);
    for (const id of starts) {
      this.arrive(id);
    }
    this.#lead(starts);
    this.#rest();
  }
  out(step: string): readonly Way[] {
    return this.#out.get(step) ?? [];
  }
  /* the gravity at a step */
  gravity(step: string): number {
    let left = 1;
    const carried = this.#carried.get(step);
    for (const one of this.#doc.gravity) {
      left *= 1 - (one.strength / MOST) * (carried?.get(one.id) ?? 0);
    }
    return (1 - left) * MOST;
  }
  against(way: Way): number {
    return (this.gravity(way.from) * way.distance) / MOST;
  }
  margin(way: Way): number {
    return way.pull - this.against(way);
  }
  /* comes to a step by a way, or begins there, with what holds from there on */
  arrive(step: string, by?: Way): void {
    const carried = new Map<string, number>();
    if (by) {
      for (const [id, share] of this.#carried.get(by.from) ?? []) {
        carried.set(id, share * (1 - by.distance / MOST));
      }
    }
    for (const one of this.#doc.gravity) {
      if (one.step === step) {
        carried.set(one.id, 1);
      }
    }
    this.#carried.set(step, carried);
  }
  /* the strongest of the ways out of a step: the first of them where two are as strong */
  strongest(step: string): Way | undefined {
    let best: Way | undefined;
    for (const way of this.out(step)) {
      if (!best || this.margin(way) > this.margin(best)) {
        best = way;
      }
    }
    return best;
  }
  /* the main path: from the start whose strongest way draws most, through the strongest door of each step */
  #lead(starts: readonly string[]): void {
    let at = starts[0];
    let most = -Infinity;
    for (const id of starts) {
      const best = this.strongest(id);
      if (best && this.margin(best) > most) {
        [at, most] = [id, this.margin(best)];
      }
    }
    while (at !== undefined) {
      this.mainSteps.push(at);
      const way = this.strongest(at);
      if (!way || this.margin(way) < 0) {
        return;
      }
      this.main.push(way.id);
      if (this.mainSteps.includes(way.to)) {
        return;
      }
      this.arrive(way.to, way);
      at = way.to;
    }
  }
  /* every other step, with what came along by the first way that leads there, the main path first */
  #rest(): void {
    const queue = [...this.mainSteps, ...[...this.#carried.keys()].filter(id => !this.mainSteps.includes(id))];
    /* what is added while it goes is gone through as well */
    for (const step of queue) {
      for (const way of this.out(step)) {
        if (!this.#carried.has(way.to)) {
          this.arrive(way.to, way);
          queue.push(way.to);
        }
      }
    }
  }
}

/* where the main path takes another way than the one that was taken */
function turnOf(walk: Walk): Turn | null {
  for (const [at, step] of walk.mainSteps.entries()) {
    const taken = walk.out(step).find(way => way.happened === 'taken');
    const takes = walk.main[at] ?? null;
    if (taken && taken.id !== takes) {
      return { step, takes, taken: taken.id };
    }
  }
  return null;
}

/** Works a graph out as its values are. */
export function worked(doc: Graph): Worked {
  const walk = new Walk(doc);
  const main = new Set(walk.main);
  const ways = new Map<string, WayWorked>();
  for (const way of waysOf(doc)) {
    const against = walk.against(way);
    const margin = way.pull - against;
    const others = walk.out(way.from).filter(one => one !== way);
    const beat = Math.max(0, ...others.map(one => Math.floor(walk.margin(one)) + 1));
    ways.set(way.id, {
      against,
      margin,
      verdict: main.has(way.id) ? 'main' : margin >= 0 ? 'opens' : way.pull > against * NEARLY ? 'ajar' : 'shut',
      opensAt: Math.ceil(against),
      mainAt: Math.ceil(against + beat),
    });
  }
  const reached = new Set(startsOf(doc));
  for (const step of reached) {
    for (const way of walk.out(step)) {
      if (ways.get(way.id)?.verdict !== 'shut') {
        reached.add(way.to);
      }
    }
  }
  return {
    main,
    mainSteps: new Set(walk.mainSteps),
    gravity: new Map(doc.steps.map(step => [step.id, walk.gravity(step.id)] as const)),
    ways,
    reached,
    turn: turnOf(walk),
  };
}

/* what each thing that can have happened at a door expects of the values; nothing where it says nothing of them */
const EXPECTED: Readonly<Record<PathWay['happened'], Verdict | null>> = {
  taken: 'main',
  opened: 'opens',
  ajar: 'ajar',
  shut: 'shut',
  untried: null,
  unknown: null,
};
/** Whether the values say something else of a door than what happened there. */
export function differs(way: Way, verdict: Verdict | undefined): boolean {
  const expected = EXPECTED[way.happened];
  return expected !== null && verdict !== undefined && expected !== verdict;
}
