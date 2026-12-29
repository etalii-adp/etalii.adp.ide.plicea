/* What is worked out from a tension graph: where the values that follow from others are, how far each wish is from what
   its party can live with, and so who is satisfied and who is left out; and how the whole moves when it is let go,
   where the party that is worst off is heard and pulls, decisions give way under lasting pressure, and who is
   satisfied starts to expect more. None of it is kept, and nothing here draws. */
import type { DeepReadonly } from '../../../../../core/platform/shapes';
import type { TensionDocument, TensionWish } from '../document';
import { LEAST, MOST } from '../disk/values';

type Graph = DeepReadonly<TensionDocument>;
/** Where each value is, by its id. */
export type Settings = ReadonlyMap<string, number>;

export const within = (value: number, least = LEAST, most = MOST): number => Math.min(most, Math.max(least, value));

/* what is this near is met: a wish is no finer than that */
const MET = 0.5;
/* how far from what it can live with a party is at odds and no longer only strained */
const FAR = 15;
/** How a party is with the settings: a party without a wish has nothing to say. */
export type Mood = 'silent' | 'satisfied' | 'strained' | 'at odds';
export const moodOf = (far: number): Exclude<Mood, 'silent'> =>
  far <= MET ? 'satisfied' : far < FAR ? 'strained' : 'at odds';

/** The influences that count: between two values of the graph, and not of a value on itself. */
export function influencesOf(doc: Graph): Graph['influences'] {
  const values = new Set(doc.values.map(value => value.id));
  return doc.influences.filter(one => one.from !== one.to && values.has(one.from) && values.has(one.to));
}
/** The values that follow from others, by their ids. */
export const followersOf = (doc: Graph): ReadonlySet<string> => new Set(influencesOf(doc).map(one => one.to));

/* enough rounds for a chain of influences, and for a circle of them to come to rest or to its ends */
const ROUNDS = 40;
/** Where every value is, with those that follow from others worked out from the ones that are set. */
export function settled(doc: Graph, set?: Settings): Map<string, number> {
  const at = new Map(doc.values.map(value => [value.id, within(set?.get(value.id) ?? value.at)] as const));
  const influences = influencesOf(doc);
  const followers = [...new Set(influences.map(one => one.to))];
  for (const id of followers) {
    at.set(id, 50);
  }
  for (let round = 0; round < ROUNDS && followers.length; round++) {
    for (const id of followers) {
      at.set(id, followed(influences, id, at));
    }
  }
  return at;
}
/* where a value is that follows from others: the middle, moved by what each of them is away from it */
const followed = (influences: Graph['influences'], id: string, at: Settings): number =>
  within(
    influences.reduce(
      (sum, one) => (one.to === id ? sum + (one.effect / 100) * ((at.get(one.from) ?? 50) - 50) : sum),
      50,
    ),
  );

/** How far a setting is outside what a wish can live with: below 0 where it is too low. */
export function beyond(wish: DeepReadonly<TensionWish>, at: number, room = wish.room): number {
  const away = at - wish.wants;
  return Math.sign(away) * Math.max(0, Math.abs(away) - room);
}

/** How every party is with a setting of the values. */
export interface Judged {
  readonly at: Settings;
  /* how far each wish is from being met, by its id */
  readonly beyond: ReadonlyMap<string, number>;
  /* how far each party is from what it can live with, by its id: that of the wish that is furthest */
  readonly far: ReadonlyMap<string, number>;
  readonly moods: ReadonlyMap<string, Mood>;
  /* the parties that are not satisfied, by their ids, in the order of the graph */
  readonly left: readonly string[];
}
/** Judges a graph where its values are, or where they are set in its place; rooms is the room of a wish where that is
    not the wish's own, as while expectations rise. */
export function judged(doc: Graph, at: Settings = settled(doc), rooms?: ReadonlyMap<string, number>): Judged {
  const outside = new Map<string, number>();
  const far = new Map<string, number>();
  for (const wish of doc.wishes) {
    const where = at.get(wish.value);
    if (where === undefined) {
      continue;
    }
    const by = beyond(wish, where, rooms?.get(wish.id));
    outside.set(wish.id, by);
    far.set(wish.party, Math.max(far.get(wish.party) ?? 0, Math.abs(by)));
  }
  const moods = new Map(
    doc.parties.map(party => {
      const by = far.get(party.id);
      return [party.id, by === undefined ? 'silent' : moodOf(by)] as const;
    }),
  );
  const left = doc.parties.filter(({ id }) => moods.get(id) === 'strained' || moods.get(id) === 'at odds');
  return { at, beyond: outside, far, moods, left: left.map(party => party.id) };
}
/** Who a graph leaves out, in a few words: nothing where it has no wish yet. */
export function leftSaid(doc: Graph, left: readonly string[]): string {
  if (!doc.wishes.length) {
    return 'No wishes yet';
  }
  return left.length ? `${left.length} left out` : 'Nobody left out';
}

/** What moves while a graph is let go: where the values are, which are still decided and how much each bears, how much
    of its room every satisfied wish has come to expect, and who is heard. The document is not changed by it. */
export interface Moving {
  at: Map<string, number>;
  decided: Set<string>;
  /* how near a decision is to giving way, from 0 to 100 */
  load: Map<string, number>;
  /* how much a wish got used to being met, from 0 to 1 */
  ease: Map<string, number>;
  /* the party that is heard, and for how long it has been */
  heard: string | null;
  since: number;
}
/** A graph as it is let go. */
export const letGo = (doc: Graph): Moving => ({
  at: settled(doc),
  decided: new Set(doc.values.filter(value => value.decided).map(value => value.id)),
  load: new Map(),
  ease: new Map(),
  heard: null,
  since: 0,
});
/* the room of every wish while the graph moves: a party that is satisfied gives less of it as time goes by */
export const roomsOf = (doc: Graph, moving: Moving): Map<string, number> =>
  new Map(doc.wishes.map(wish => [wish.id, wish.room * (1 - 0.65 * (moving.ease.get(wish.id) ?? 0))] as const));

/* how much more the party that is heard pulls, how much worse off another has to be to be heard in its place, and the
   least time it is heard, in seconds */
const HEARD = 4;
const WORSE = 6;
const LEAST_HEARD = 1.5;
/* who is heard: the one that is worst off, for a while at least, and until another is clearly worse off */
function hears(moving: Moving, far: ReadonlyMap<string, number>, seconds: number): void {
  moving.since += seconds;
  let [worst, most] = ['', MET];
  for (const [party, by] of far) {
    if (by > most) {
      [worst, most] = [party, by];
    }
  }
  const now = moving.heard === null ? 0 : (far.get(moving.heard) ?? 0);
  if (now <= MET || (moving.since > LEAST_HEARD && most > now + WORSE)) {
    if (moving.heard !== (worst || null)) {
      moving.since = 0;
    }
    moving.heard = worst || null;
  }
}
/* what pulls on every value: the wishes that are not met, and through the influences what pulls on what follows */
function pulls(doc: Graph, moving: Moving, outside: ReadonlyMap<string, number>): Map<string, number> {
  const pull = new Map<string, number>();
  for (const wish of doc.wishes) {
    const by = outside.get(wish.id) ?? 0;
    pull.set(wish.value, (pull.get(wish.value) ?? 0) - by * wish.strength * (wish.party === moving.heard ? HEARD : 1));
  }
  const influences = influencesOf(doc);
  for (let round = 0; round < 4; round++) {
    const own = new Map(pull);
    for (const one of influences) {
      const onto = own.get(one.to) ?? 0;
      pull.set(one.from, (pull.get(one.from) ?? 0) + ((one.effect / 100) * within(onto, -400, 400)) / 4);
    }
  }
  return pull;
}
/** Moves a graph on by a moment, in seconds. What a person holds is not moved. */
export function moved(doc: Graph, moving: Moving, seconds: number, held?: string): void {
  const judge = judged(doc, moving.at, roomsOf(doc, moving));
  for (const wish of doc.wishes) {
    const met = Math.abs(judge.beyond.get(wish.id) ?? 0) <= MET;
    const ease = moving.ease.get(wish.id) ?? 0;
    moving.ease.set(wish.id, within(ease + seconds * (met ? 0.05 : -0.35), 0, 1));
  }
  hears(moving, judge.far, seconds);
  const pull = pulls(doc, moving, judge.beyond);
  const followers = followersOf(doc);
  for (const value of doc.values) {
    if (followers.has(value.id) || value.id === held) {
      continue;
    }
    const by = pull.get(value.id) ?? 0;
    if (moving.decided.has(value.id)) {
      const load = within((moving.load.get(value.id) ?? 0) + (Math.abs(by) - 25) * seconds * 0.12);
      moving.load.set(value.id, load);
      if (load >= MOST) {
        moving.decided.delete(value.id);
        moving.load.delete(value.id);
      }
      continue;
    }
    moving.at.set(value.id, within((moving.at.get(value.id) ?? value.at) + within(by * 0.12, -22, 22) * seconds));
  }
  const influences = influencesOf(doc);
  /* what follows does so with some delay */
  for (const id of followers) {
    const [now, to] = [moving.at.get(id) ?? 50, followed(influences, id, moving.at)];
    moving.at.set(id, now + (to - now) * Math.min(1, seconds * 2.5));
  }
}
