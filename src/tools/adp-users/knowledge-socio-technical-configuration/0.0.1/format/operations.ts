/* What a person does to a socio-technical configuration, with the Toolbox, the Properties, the keys, the context menus
   and the pointer: each changes a document and answers the part to mark afterwards (format/parts.ts). The agent
   changes a configuration with these as a person does, so nothing here reads a page. */
import type { ConfigAlike, ConfigDocument, ConfigElement, ConfigState, ConfigTopic } from '../document';
import { COLORS } from '../disk/values';
import { LISTS, elementOfId, freeId, idOfElement, isPlace, placeOf, placesOf, segmentsOf } from './parts';

/** What something is called that a person did not name. */
export const NEW = { topic: 'New topic', ring: 'New ring', segment: 'New segment', element: 'New element' } as const;

function named(name: string | undefined, otherwise: string): string {
  const said = name?.trim() ?? '';
  return said === '' ? otherwise : said;
}
/* moves an entry of a list to another place in it */
function moveIn(list: unknown[], from: number, to: number): number {
  const [one] = list.splice(from, 1);
  const at = Math.max(0, Math.min(list.length, to));
  if (one !== undefined) {
    list.splice(at, 0, one);
  }
  return at;
}

/** Adds a topic, in a color no other has where one is left. */
export function addTopic(doc: ConfigDocument, name?: string, color?: string): string {
  const free = COLORS.find(one => !doc.topics.some(topic => topic.color === one));
  const topic: ConfigTopic = {
    id: freeId(doc),
    name: named(name, NEW.topic),
    color: color ?? free ?? COLORS[doc.topics.length % COLORS.length] ?? 'blue',
  };
  return `t.${doc.topics.push(topic) - 1}`;
}
/** Adds a ring: outermost, or at a place counted from the middle. */
export function addRing(doc: ConfigDocument, name?: string, at = doc.rings.length): string {
  const place = Math.max(0, Math.min(doc.rings.length, at));
  doc.rings.splice(place, 0, { id: freeId(doc), name: named(name, NEW.ring) });
  return `r.${place}`;
}
/** Cuts a segment into a ring: the last of it, or at a place among its segments. The first segment of a ring takes
    what was in the ring. */
export function addSegment(doc: ConfigDocument, ring: number, name?: string, at?: number): string {
  const into = doc.rings[ring];
  if (!into) {
    return '';
  }
  const own = doc.segments.filter(one => one.ring === into.id);
  const segment = { id: freeId(doc), name: named(name, NEW.segment), ring: into.id };
  const before = at === undefined ? undefined : own[Math.max(0, at)];
  const last = own[own.length - 1];
  const place = before ? doc.segments.indexOf(before) : last ? doc.segments.indexOf(last) + 1 : doc.segments.length;
  doc.segments.splice(place, 0, segment);
  if (!own.length) {
    for (const element of doc.elements) {
      element.in = element.in === into.id ? segment.id : element.in;
    }
  }
  return `s.${place}`;
}
/** Adds an element in a place, for the topics that rest on it. Nothing is added where the place is none. */
export function addElement(
  doc: ConfigDocument,
  given: { name?: string | undefined; in: string; topics: readonly string[]; state?: ConfigState | undefined },
): string {
  if (!isPlace(doc, given.in)) {
    return '';
  }
  const element: ConfigElement = {
    id: freeId(doc),
    name: named(given.name, NEW.element),
    in: given.in,
    state: given.state ?? 'present',
    topics: [...new Set(given.topics)].filter(id => doc.topics.some(topic => topic.id === id)),
  };
  return `e.${doc.elements.push(element) - 1}`;
}
/** Where an element goes that is added without a place: the first place there is. */
export const firstPlace = (doc: ConfigDocument): string | undefined => placesOf(doc)[0]?.id;

/** What a topic says beside its name; what is not given stays. */
export function setTopic(doc: ConfigDocument, at: number, to: Partial<Pick<ConfigTopic, 'color' | 'x' | 'y'>>): string {
  const topic = doc.topics[at];
  if (topic) {
    topic.color = to.color ?? topic.color;
    if (to.x !== undefined && to.y !== undefined) {
      [topic.x, topic.y] = [Math.round(to.x), Math.round(to.y)];
    }
  }
  return `t.${at}`;
}
/** Lets the wheels stand in a circle again: no topic keeps a place of its own. */
export function arrange(doc: ConfigDocument): string {
  for (const topic of doc.topics) {
    delete topic.x;
    delete topic.y;
  }
  return '';
}
/** Gives a topic another place in the order of the wheels. */
export const moveTopic = (doc: ConfigDocument, at: number, to: number): string => `t.${moveIn(doc.topics, at, to)}`;
/** Gives a ring another place, counted from the middle. */
export const moveRing = (doc: ConfigDocument, at: number, to: number): string => `r.${moveIn(doc.rings, at, to)}`;
/** Moves a segment to another ring, to another place among the segments of its ring, or both. The first segment of a
    ring takes what was in the ring, and a ring that loses its last gets what was in the segment. */
export function moveSegment(
  doc: ConfigDocument,
  at: number,
  to: { ring?: string | undefined; place?: number | undefined },
): string {
  const segment = doc.segments[at];
  const ring = doc.rings.find(one => one.id === (to.ring ?? segment?.ring));
  if (!segment || !ring) {
    return `s.${at}`;
  }
  const was = segment.ring;
  if (ring.id !== was && !segmentsOf(doc, ring.id).length) {
    for (const element of doc.elements) {
      element.in = element.in === ring.id ? segment.id : element.in;
    }
  }
  doc.segments.splice(at, 1);
  segment.ring = ring.id;
  const own = doc.segments.filter(one => one.ring === ring.id);
  const before = to.place === undefined ? undefined : own[Math.max(0, to.place)];
  const last = own[own.length - 1];
  const place = before ? doc.segments.indexOf(before) : last ? doc.segments.indexOf(last) + 1 : doc.segments.length;
  doc.segments.splice(place, 0, segment);
  return `s.${place}`;
}
/** What an element says beside its name; what is not given stays. A place that is none and topics that are none are
    left out, and an element keeps its last topic: without one no wheel shows it. */
export function setElement(
  doc: ConfigDocument,
  at: number,
  to: { in?: string | undefined; state?: ConfigState | undefined; topics?: readonly string[] | undefined },
): string {
  const element = doc.elements[at];
  if (element) {
    element.in = to.in !== undefined && isPlace(doc, to.in) ? to.in : element.in;
    element.state = to.state ?? element.state;
    const topics = [...new Set(to.topics)].filter(id => doc.topics.some(topic => topic.id === id));
    element.topics = topics.length ? topics : element.topics;
  }
  return `e.${at}`;
}
/** Lets a topic rest on an element too, or no longer. */
export function share(doc: ConfigDocument, at: number, topic: string, on = true): string {
  const element = doc.elements[at];
  if (element) {
    const topics = element.topics.filter(id => id !== topic);
    setElement(doc, at, { topics: on ? [...topics, topic] : topics });
  }
  return `e.${at}`;
}
/** Says that two elements look alike, and why; the two that are said so already keep their line, with the reason
    where one is given. Nothing for an element and itself. */
export function markAlike(doc: ConfigDocument, a: number, b: number, why?: string): string {
  const [one, other] = [doc.elements[a], doc.elements[b]];
  if (!one || !other || one.id === other.id) {
    return '';
  }
  let at = doc.alike.findIndex(
    old => (old.a === one.id && old.b === other.id) || (old.a === other.id && old.b === one.id),
  );
  if (at < 0) {
    const made: ConfigAlike = { id: freeId(doc), a: one.id, b: other.id };
    at = doc.alike.push(made) - 1;
  }
  const found = doc.alike[at];
  if (found && why !== undefined) {
    if (why.trim()) {
      found.why = why.trim();
    } else {
      delete found.why;
    }
  }
  return `a.${at}`;
}
/** Makes one element of two that turned out to be the same: the first stays, with the topics of both, and what was
    said to be like the other is like it. */
export function merge(doc: ConfigDocument, keep: number, other: number): string {
  const [kept, gone] = [doc.elements[keep], doc.elements[other]];
  if (!kept || !gone || kept === gone) {
    return '';
  }
  kept.topics = [...new Set([...kept.topics, ...gone.topics])];
  if (!kept.note && gone.note) {
    kept.note = gone.note;
  }
  for (const one of doc.alike) {
    one.a = one.a === gone.id ? kept.id : one.a;
    one.b = one.b === gone.id ? kept.id : one.b;
  }
  const seen = new Set<string>();
  doc.alike = doc.alike.filter(one => {
    const pair = [one.a, one.b].sort((a, b) => a.localeCompare(b)).join(' ');
    const stays = one.a !== one.b && !seen.has(pair);
    seen.add(pair);
    return stays;
  });
  doc.elements.splice(other, 1);
  return elementOfId(doc, kept.id) ?? '';
}

/* the ids of what goes with the parts that are taken away: the segments of a ring, the elements of a segment unless
   it is the last of its ring, and the elements only a topic that goes rests on */
function goingWith(doc: ConfigDocument, ids: ReadonlySet<string>): Set<string> {
  const going = new Set(ids);
  for (const segment of doc.segments) {
    if (going.has(segment.ring)) {
      going.add(segment.id);
    }
  }
  for (const element of doc.elements) {
    const segment = doc.segments.find(one => one.id === element.in);
    const lastOfRing =
      segment && !going.has(segment.ring) && segmentsOf(doc, segment.ring).every(one => going.has(one.id));
    const alone = element.topics.length > 0 && element.topics.every(id => going.has(id));
    if ((going.has(element.in) && !lastOfRing) || alone) {
      going.add(element.id);
    }
  }
  return going;
}
/** Takes parts away: a topic with the elements only it rests on, a ring with its segments and what is in them, a
    segment with what is in it (the last segment of a ring leaves that to the ring), and an element with what was said
    to be like it. */
export function removeElements(doc: ConfigDocument, elements: readonly string[]): string {
  const going = goingWith(doc, new Set(elements.flatMap(element => idOfElement(doc, element) ?? [])));
  for (const element of doc.elements) {
    const segment = doc.segments.find(one => one.id === element.in);
    if (segment && going.has(segment.id) && !going.has(element.id)) {
      element.in = segment.ring;
    }
    element.topics = element.topics.filter(id => !going.has(id));
  }
  doc.topics = doc.topics.filter(one => !going.has(one.id));
  doc.rings = doc.rings.filter(one => !going.has(one.id));
  doc.segments = doc.segments.filter(one => !going.has(one.id));
  doc.elements = doc.elements.filter(one => !going.has(one.id));
  doc.alike = doc.alike.filter(one => !going.has(one.id) && !going.has(one.a) && !going.has(one.b));
  return '';
}
/** How many elements go with a part that is taken away. */
export function attached(doc: ConfigDocument, element: string): number {
  const id = idOfElement(doc, element);
  if (id === undefined || placeOf(element)?.what === 'e') {
    return 0;
  }
  const going = goingWith(doc, new Set([id]));
  return doc.elements.filter(one => going.has(one.id)).length;
}

/** The texts a part has beside its name; an empty one is taken away. */
export type ConfigText = 'note' | 'icon' | 'why';
/** Sets one of them: a note and an icon of a topic and of an element, and why two are alike. */
export function setText(doc: ConfigDocument, element: string, what: ConfigText, text: string): string {
  const place = placeOf(element);
  let one: Partial<Record<ConfigText, string>> | undefined;
  if (what === 'why') {
    one = place?.what === 'a' ? doc.alike[place.at] : undefined;
  } else if (place?.what === 't') {
    one = doc.topics[place.at];
  } else if (place?.what === 'e') {
    one = doc.elements[place.at];
  }
  if (!one) {
    return element;
  }
  if (text.trim()) {
    one[what] = text.trim();
  } else {
    Reflect.deleteProperty(one, what);
  }
  return element;
}
/** Gives a part another name; an empty one changes nothing. */
export function rename(doc: ConfigDocument, element: string, text: string): string {
  const place = placeOf(element);
  const name = text.trim();
  if (place && place.what !== 'a' && name) {
    const one = doc[LISTS[place.what]][place.at];
    if (one) {
      one.name = name;
    }
  }
  return element;
}
