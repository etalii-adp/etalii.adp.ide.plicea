/* How the parts of a socio-technical configuration are told, to a person and to the agent alike. */
import type { DeepReadonly } from '../../../../../core/platform/shapes';
import type { ConfigDocument, ConfigState } from '../document';

/* how an element stands: how it is told, and the icon of Plicea it has in a menu */
export const STATE_SAID: Readonly<Record<ConfigState, { readonly label: string; readonly icon: string }>> = {
  present: { label: 'In place', icon: 'check' },
  needed: { label: 'Needed, not in place', icon: 'plus' },
  strained: { label: 'Under strain', icon: 'warning' },
};

type Config = DeepReadonly<ConfigDocument>;

export const topicNamed = (doc: Config, id: string): string =>
  doc.topics.find(one => one.id === id)?.name ?? `${id} (no such topic)`;
export const elementNamed = (doc: Config, id: string): string =>
  doc.elements.find(one => one.id === id)?.name ?? `${id} (no such element)`;
/** Where an element is, in words: its ring, and its segment where the ring is cut. */
export function placeNamed(doc: Config, id: string): string {
  const segment = doc.segments.find(one => one.id === id);
  const ring = doc.rings.find(one => one.id === (segment?.ring ?? id));
  if (segment) {
    return ring ? `${segment.name} (${ring.name})` : segment.name;
  }
  return ring?.name ?? `${id} (no such place)`;
}
/** How many of something, in words. */
export const counted = (count: number, one: string, many = `${one}s`): string => `${count} ${count === 1 ? one : many}`;
