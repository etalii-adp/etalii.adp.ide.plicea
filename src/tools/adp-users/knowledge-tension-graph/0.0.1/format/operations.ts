/* What a person does to a tension graph, with the Toolbox, the Properties, the keys, the context menus and the pointer:
   each changes a document and answers the element to mark afterwards: a letter for what it is ("v" a value, "p" a
   party, "w" a wish, "i" an influence, "a" a kept attempt) and its place in its list, as "v.2". The agent changes a
   graph with these as a person does, so nothing here reads a page. */
import type { DeepReadonly } from '../../../../../core/platform/shapes';
import type { TensionAttempt, TensionDocument, TensionInfluence, TensionWish } from '../document';
import { LEAST, MOST, MOST_ROOM, STRENGTHS } from '../disk/values';
import { followersOf, settled, within } from './tension';
import { newShortGuid } from '../../../../../core/platform/ids';
import { namesIn } from '../../../../../core/platform/fields';
import { nth } from '../../../../../core/platform/present';

type Graph = DeepReadonly<TensionDocument>;

/* the lists of a graph, by the letter of what they hold */
const LISTS = { v: 'values', p: 'parties', w: 'wishes', i: 'influences', a: 'attempts' } as const;
type Letter = keyof typeof LISTS;
const LETTERS = namesIn(LISTS);

/** What an element of the canvas is: the letter of its list and its place in it; nothing for what is none. */
export function placeOf(element: string): { what: Letter; at: number } | undefined {
  const [letter, place] = element.split('.');
  const what = LETTERS.find(one => one === letter);
  const at = Number(place);
  return what && Number.isInteger(at) ? { what, at } : undefined;
}
/** Every element of a graph, as Select All selects it. */
export const elementsOf = (doc: Graph): string[] =>
  LETTERS.flatMap(what => doc[LISTS[what]].map((_, at) => `${what}.${at}`));
/** The id of an element, as a collaboration and a linked item know it. */
export function idOfElement(doc: Graph, element: string): string | undefined {
  const place = placeOf(element);
  return place && doc[LISTS[place.what]][place.at]?.id;
}
/** The element that has an id, the other way about. */
export function elementOfId(doc: Graph, id: string): string | undefined {
  for (const what of LETTERS) {
    const at = doc[LISTS[what]].findIndex(one => one.id === id);
    if (at >= 0) {
      return `${what}.${at}`;
    }
  }
  return undefined;
}
/** An id nothing of a graph has. */
export function freeId(doc: Graph): string {
  let id = newShortGuid();
  while (elementOfId(doc, id) !== undefined) {
    id = newShortGuid();
  }
  return id;
}

/** What something is called that a person did not name. */
export const NEW = { value: 'New value', party: 'New party', need: 'New need' } as const;
export const whole = (value: number, least = LEAST, most = MOST): number => Math.round(within(value, least, most));

/** The name of a value or a party by its id, and of an influence or a wish by what it joins. */
export const valueNamed = (doc: Graph, id: string): string =>
  doc.values.find(one => one.id === id)?.name ?? `${id} (no such value)`;
export const partyNamed = (doc: Graph, id: string): string =>
  doc.parties.find(one => one.id === id)?.name ?? `${id} (no such party)`;

/** Adds a value, at a place round the wheel or after every one. */
export function addValue(doc: TensionDocument, name: string = NEW.value, at = doc.values.length): string {
  const place = whole(at, 0, doc.values.length);
  doc.values.splice(place, 0, {
    id: freeId(doc),
    name: name.trim() || NEW.value,
    low: 'low',
    high: 'high',
    at: 50,
  });
  return `v.${place}`;
}
/** Adds a party, or a need of the situation. */
export function addParty(doc: TensionDocument, need = false, name: string = need ? NEW.need : NEW.party): string {
  const called = name.trim() || (need ? NEW.need : NEW.party);
  return `p.${doc.parties.push({ id: freeId(doc), name: called, ...(need ? { need } : {}) }) - 1}`;
}
/** Makes the wish of a party of a value, and answers the one it has already where it has one. It starts where the value
    is, with some room, so that what a party really wants is dragged from there. */
export function addWish(doc: TensionDocument, party: number, value: number): string {
  const [who, what] = [doc.parties[party], doc.values[value]];
  if (!who || !what) {
    return '';
  }
  const found = doc.wishes.findIndex(one => one.party === who.id && one.value === what.id);
  if (found >= 0) {
    return `w.${found}`;
  }
  const wish: TensionWish = {
    id: freeId(doc),
    party: who.id,
    value: what.id,
    wants: whole(settled(doc).get(what.id) ?? what.at),
    room: 15,
    strength: 2,
  };
  return `w.${doc.wishes.push(wish) - 1}`;
}
/** Why a value cannot influence another; nothing where it can. */
export function whyNotInfluence(doc: Graph, from: string, to: string): string | null {
  if (from === to) {
    return 'A value cannot influence itself.';
  }
  const known = (id: string): boolean => doc.values.some(one => one.id === id);
  return known(from) && known(to) ? null : 'Both ends of an influence are values of this graph.';
}
/** Makes a value follow from another, and answers the influence there is already where there is one. */
export function addInfluence(doc: TensionDocument, from: number, to: number): string {
  const [one, other] = [doc.values[from], doc.values[to]];
  if (!one || !other || whyNotInfluence(doc, one.id, other.id)) {
    return '';
  }
  const found = doc.influences.findIndex(old => old.from === one.id && old.to === other.id);
  if (found >= 0) {
    return `i.${found}`;
  }
  /* what follows is no longer set by anybody */
  delete other.decided;
  const influence: TensionInfluence = {
    id: freeId(doc),
    from: one.id,
    to: other.id,
    effect: 40,
    certainty: 'guess',
  };
  return `i.${doc.influences.push(influence) - 1}`;
}
/** Joins what was dragged with what it was let go on: a party and a value by a wish, a value and a value by an
    influence. Two parties cannot be joined: they meet in the values. */
export function join(doc: TensionDocument, from: string, to: string): string {
  const [one, other] = [placeOf(from), placeOf(to)];
  if (!one || !other) {
    return '';
  }
  if (one.what === 'v' && other.what === 'v') {
    return addInfluence(doc, one.at, other.at);
  }
  if (one.what === 'p' && other.what === 'v') {
    return addWish(doc, one.at, other.at);
  }
  if (one.what === 'v' && other.what === 'p') {
    return addWish(doc, other.at, one.at);
  }
  return '';
}
/** Joins what was dragged with something new, let go on the empty canvas: a value, at the place round the wheel it was
    let go. */
export function joinNew(doc: TensionDocument, from: string, at: number): string {
  const id = idOfElement(doc, from);
  if (id === undefined) {
    return '';
  }
  const made = addValue(doc, NEW.value, at);
  join(doc, elementOfId(doc, id) ?? '', made);
  return made;
}

/** Takes elements away: a value and a party with every wish and influence of theirs. */
export function removeElements(doc: TensionDocument, elements: readonly string[]): string {
  const ids = new Set(elements.flatMap(element => idOfElement(doc, element) ?? []));
  doc.values = doc.values.filter(one => !ids.has(one.id));
  doc.parties = doc.parties.filter(one => !ids.has(one.id));
  doc.wishes = doc.wishes.filter(one => !ids.has(one.id) && !ids.has(one.party) && !ids.has(one.value));
  doc.influences = doc.influences.filter(one => !ids.has(one.id) && !ids.has(one.from) && !ids.has(one.to));
  doc.attempts = doc.attempts.filter(one => !ids.has(one.id));
  for (const attempt of doc.attempts) {
    attempt.settings = attempt.settings.filter(one => !ids.has(one.value));
  }
  return '';
}
/** How many wishes and influences go with an element. */
export function attached(doc: Graph, element: string): number {
  const id = idOfElement(doc, element);
  return (
    doc.wishes.filter(one => one.party === id || one.value === id).length +
    doc.influences.filter(one => one.from === id || one.to === id).length
  );
}

/** The name of an element that has one; nothing for a wish and an influence. */
export function nameOf(doc: Graph, element: string): string | undefined {
  const place = placeOf(element);
  switch (place?.what) {
    case 'v':
      return doc.values[place.at]?.name;
    case 'p':
      return doc.parties[place.at]?.name;
    case 'a':
      return doc.attempts[place.at]?.name;
    default:
      return undefined;
  }
}
/** Gives an element another name; an empty one changes nothing. */
export function rename(doc: TensionDocument, element: string, text: string): string {
  const place = placeOf(element);
  const name = text.trim();
  const one =
    place?.what === 'v'
      ? doc.values[place.at]
      : place?.what === 'p'
        ? doc.parties[place.at]
        : place?.what === 'a'
          ? doc.attempts[place.at]
          : undefined;
  if (one && name) {
    one.name = name;
  }
  return element;
}

/** Decides where a value is, so that it holds while the wishes pull on it. */
export function decide(doc: TensionDocument, value: number, at: number): string {
  const one = doc.values[value];
  if (one) {
    one.at = whole(at);
    one.decided = true;
  }
  return `v.${value}`;
}
/** Lets a value go that was decided, or decides it where it is. */
export function setDecided(doc: TensionDocument, value: number, decided: boolean): string {
  const one = doc.values[value];
  if (one && decided) {
    one.decided = true;
  } else if (one) {
    delete one.decided;
  }
  return `v.${value}`;
}
/** Puts a value at another place round the wheel. */
export function placeValue(doc: TensionDocument, value: number, to: number): string {
  const [one] = doc.values.splice(value, 1);
  if (!one) {
    return '';
  }
  const place = whole(to, 0, doc.values.length);
  doc.values.splice(place, 0, one);
  return `v.${place}`;
}
/** What a wish says; what is not given stays. */
export function setWish(
  doc: TensionDocument,
  wish: number,
  to: Partial<Pick<TensionWish, 'wants' | 'room' | 'strength' | 'because'>>,
): string {
  const one = doc.wishes[wish];
  if (!one) {
    return '';
  }
  one.wants = whole(to.wants ?? one.wants);
  one.room = whole(to.room ?? one.room, 0, MOST_ROOM);
  one.strength = whole(to.strength ?? one.strength, STRENGTHS.least, STRENGTHS.most);
  if (to.because?.trim()) {
    one.because = to.because.trim();
  } else if (to.because !== undefined) {
    delete one.because;
  }
  return `w.${wish}`;
}
/** Moves a value that follows from no other, or what a wish wants, by its id. */
export function nudge(doc: TensionDocument, id: string, by: number): void {
  const wish = doc.wishes.find(one => one.id === id);
  if (wish) {
    wish.wants = within(wish.wants + by);
  }
  const at = doc.values.findIndex(value => value.id === id);
  if (at >= 0 && !followersOf(doc).has(id)) {
    decide(doc, at, within(nth(doc.values, at).at + by));
  }
}
/** What an influence says; what is not given stays. */
export function setInfluence(
  doc: TensionDocument,
  influence: number,
  to: Partial<Pick<TensionInfluence, 'effect' | 'certainty' | 'claimed'>>,
): string {
  const one = doc.influences[influence];
  if (!one) {
    return '';
  }
  one.effect = whole(to.effect ?? one.effect, -MOST, MOST);
  one.certainty = to.certainty ?? one.certainty;
  if (to.claimed?.trim()) {
    one.claimed = to.claimed.trim();
  } else if (to.claimed !== undefined) {
    delete one.claimed;
  }
  return `i.${influence}`;
}

/** Sets the values that nobody else sets, each where a map says; one it does not name stays where it is. */
export function setValues(doc: TensionDocument, to: ReadonlyMap<string, number>, decided: boolean): void {
  const followers = followersOf(doc);
  for (const value of doc.values) {
    const at = to.get(value.id);
    if (at === undefined || followers.has(value.id)) {
      continue;
    }
    value.at = whole(at);
    if (decided) {
      value.decided = true;
    }
  }
}
/** Keeps how the values are set now as an attempt, to compare it with others. */
export function keepAttempt(doc: TensionDocument, name = `Attempt ${doc.attempts.length + 1}`): string {
  const followers = followersOf(doc);
  const attempt: TensionAttempt = {
    id: freeId(doc),
    name: name.trim() || `Attempt ${doc.attempts.length + 1}`,
    settings: doc.values.filter(one => !followers.has(one.id)).map(one => ({ value: one.id, at: one.at })),
  };
  return `a.${doc.attempts.push(attempt) - 1}`;
}
export const settingsOf = (attempt: DeepReadonly<TensionAttempt>): Map<string, number> =>
  new Map(attempt.settings.map(one => [one.value, one.at]));
/** Sets the values as an attempt had them. */
export function setAttempt(doc: TensionDocument, attempt: number): string {
  const one = doc.attempts[attempt];
  if (one) {
    setValues(doc, settingsOf(one), true);
  }
  return `a.${attempt}`;
}

/** Puts the values in an order in which those that one party wishes something of are beside each other, and what follows
    beside what it follows from, so that fewer lines cross the wheel. */
export function tidy(doc: TensionDocument): string {
  let order = doc.values.map(value => value.id);
  let cost = crossing(doc, order);
  for (let better = true; better;) {
    better = false;
    for (let from = 0; from < order.length; from++) {
      for (let to = 0; to < order.length; to++) {
        const next = order.filter((_, at) => at !== from);
        next.splice(to, 0, nth(order, from));
        const now = crossing(doc, next);
        if (now < cost - 1e-9) {
          [order, cost, better] = [next, now, true];
        }
      }
    }
  }
  const byId = new Map(doc.values.map(value => [value.id, value]));
  doc.values = order.flatMap(id => byId.get(id) ?? []);
  return '';
}
/* how far apart what belongs together is, in an order of the values */
function crossing(doc: Graph, order: readonly string[]): number {
  const place = new Map(order.map((id, at) => [id, at]));
  const apart = (one: string, other: string): number => {
    const by = Math.abs((place.get(one) ?? 0) - (place.get(other) ?? 0));
    return Math.min(by, order.length - by);
  };
  let cost = 0;
  for (const party of doc.parties) {
    const own = doc.wishes.filter(wish => wish.party === party.id);
    own.forEach((wish, at) => {
      for (const other of own.slice(at + 1)) {
        cost += apart(wish.value, other.value);
      }
    });
  }
  for (const one of doc.influences) {
    cost += apart(one.from, one.to) * 0.2;
  }
  return cost;
}
