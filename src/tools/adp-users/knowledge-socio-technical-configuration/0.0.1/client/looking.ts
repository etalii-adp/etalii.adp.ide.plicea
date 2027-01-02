/* How a person looks at a socio-technical configuration on this page: what is searched for, which rings show, which
   segments and rings, and which states, are ghosted, and where in which wheel the last click was. None of it is part
   of the document: two people who work on one configuration each look at it their own way. It is kept by the item, so
   that the Toolbox, which adds outside the page, knows it too. */
import { useEffect, useState } from 'preact/hooks';
import type { DeepReadonly } from '../../../../../core/client/portal/tool/kit';
import type { ConfigDocument, ConfigElement, ConfigState } from '../document';
import { ringOfPlace } from '../format/parts';
import { STATE_SAID, placeNamed } from '../format/words';

export interface Looking {
  readonly search: string;
  /* the ids of the rings that do not show */
  readonly hidden: ReadonlySet<string>;
  /* the ids of the segments and rings whose elements are ghosted, and the states that are */
  readonly ghosted: ReadonlySet<string>;
  readonly states: ReadonlySet<ConfigState>;
  /* where the last click in a wheel was: the place of the topic, and the segment or ring */
  readonly clicked: { readonly topic: number; readonly place: string | undefined } | null;
  /* the panel that sets these: whether it is open, and how large */
  readonly panel: { readonly open: boolean; readonly width: number; readonly height: number };
}
const START: Looking = {
  search: '',
  hidden: new Set(),
  ghosted: new Set(),
  states: new Set(),
  clicked: null,
  panel: { open: false, width: 280, height: 340 },
};

const looks = new Map<string, Looking>();
const heard = new Map<string, Set<() => void>>();
/** How an item is looked at now. */
export const lookingAt = (item: string): Looking => looks.get(item) ?? START;
/** Looks at an item another way. */
export function lookAt(item: string, to: Partial<Looking>): void {
  looks.set(item, { ...lookingAt(item), ...to });
  for (const tell of heard.get(item) ?? []) {
    tell();
  }
}
/** How an item is looked at, for a page that is drawn again when that changes. */
export function useLooking(item: string): Looking {
  const [, redraw] = useState(0);
  useEffect(() => {
    const tell = (): void => {
      redraw(count => count + 1);
    };
    const all = heard.get(item) ?? new Set();
    heard.set(item, all.add(tell));
    return () => void all.delete(tell);
  }, [item]);
  return lookingAt(item);
}
/** A set with one of its members in or out. */
export function toggled<T>(all: ReadonlySet<T>, one: T): Set<T> {
  const next = new Set(all);
  if (!next.delete(one)) {
    next.add(one);
  }
  return next;
}

type Config = DeepReadonly<ConfigDocument>;
/** Whether anything is searched for or ghosted. */
export const narrowed = (looking: Looking): boolean =>
  !!looking.search.trim() || looking.ghosted.size > 0 || looking.states.size > 0;
/** Whether an element stays as it is: it is not ghosted by its place or its state, and it has every word that is
    searched for, in its name, its note, its place, its state or the name of one of its topics. */
export function stays(doc: Config, looking: Looking, element: DeepReadonly<ConfigElement>): boolean {
  if (
    looking.ghosted.has(element.in) ||
    looking.ghosted.has(ringOfPlace(doc, element.in)?.id ?? '') ||
    looking.states.has(element.state)
  ) {
    return false;
  }
  const terms = looking.search.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) {
    return true;
  }
  const words = [element.name, element.note ?? '', placeNamed(doc, element.in), STATE_SAID[element.state].label]
    .join(' ')
    .toLowerCase();
  const topics = doc.topics.filter(topic => element.topics.includes(topic.id)).map(topic => topic.name.toLowerCase());
  return terms.every(term => words.includes(term) || topics.some(name => name.includes(term)));
}
