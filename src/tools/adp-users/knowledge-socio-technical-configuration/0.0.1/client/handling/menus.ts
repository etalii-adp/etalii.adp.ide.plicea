/* The context menus of what is on a socio-technical configuration: a topic, an element, a segment, a ring, and a place
   in a wheel, which has the entries of its topic, its segment and its ring. */
import { KEYS, type MenuEntry } from '../../../../../../core/client/portal/tool/kit';
import type { ConfigDocument } from '../../document';
import { COLORS, STATES } from '../../disk/values';
import {
  addElement,
  addRing,
  addSegment,
  attached,
  removeElements,
  setElement,
  setTopic,
  share,
} from '../../format/operations';
import { bridgeOf, elementOfId, idOfElement, isPlace, placeOf, placesOf, segmentsOf } from '../../format/parts';
import { STATE_SAID, counted, placeNamed } from '../../format/words';
import { toggled } from '../looking';
import type { ConfigShown } from '../opened';
import { pickIcon } from '../sheets';
import type { ConfigDrawn, ConfigState } from '../use-config';

const titled = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

export interface ConfigMenus {
  /* the menu of a part, and that of a place in the wheel of a topic */
  readonly of: (element: string, topic?: number) => MenuEntry[];
  readonly inWheel: (topic: number, place: string | undefined) => MenuEntry[];
}

/** The menus of what is on the configuration. */
export function menus(
  { host, item, change }: ConfigShown,
  { selecting, no, run, rename, offered, plane, looking, look }: ConfigState,
  { doc }: ConfigDrawn,
): ConfigMenus {
  const entry = (
    label: string,
    icon: string,
    operation: (d: ConfigDocument) => string,
    more: { typing?: boolean; shortcut?: string } = {},
  ): MenuEntry => ({
    label,
    icon,
    shortcut: more.shortcut,
    disabled: no,
    action: () => {
      run(operation, more.typing);
    },
  });
  const removal = (label: string, elements: readonly string[], going = 0): MenuEntry => ({
    label,
    sub: going ? `With ${counted(going, 'element')}` : undefined,
    shortcut: KEYS.remove,
    icon: 'trash',
    disabled: no,
    action: () => {
      run(d => removeElements(d, elements));
    },
  });
  const renames = (element: string, label = 'Rename'): MenuEntry => ({
    label,
    shortcut: KEYS.rename,
    disabled: no,
    action: () => {
      rename(element);
    },
  });
  const icons = (element: string, one: { name: string; icon?: string | undefined }): MenuEntry => ({
    label: 'Change Icon',
    icon: one.icon ?? 'star',
    disabled: no,
    action: () => {
      const box = plane.current?.querySelector(`[data-el="${element}"]`)?.getBoundingClientRect();
      pickIcon(
        { host, change },
        { element, name: one.name, icon: one.icon },
        { x: box?.left ?? 0, y: (box?.bottom ?? 0) + 4 },
      );
    },
  });
  /* adds an element in a place, for a topic, and lets it be named at once */
  const adds = (label: string, topic: number | undefined, place: string | undefined): MenuEntry => {
    const into = place !== undefined && isPlace(doc, place) ? place : placesOf(doc)[0]?.id;
    const of = topic === undefined ? undefined : doc.topics[topic]?.id;
    return into === undefined || of === undefined
      ? null
      : entry(label, 'plus', d => addElement(d, { in: into, topics: [of] }), { typing: true, shortcut: KEYS.addChild });
  };

  const topicEntries = (at: number, place?: string): MenuEntry[] => {
    const topic = doc.topics[at];
    const element = `t.${at}`;
    return topic
      ? [
          adds(place === undefined ? 'Add Element' : 'Add Element Here', at, place),
          '-',
          renames(element, 'Rename Topic'),
          host.links.entry(item, topic.id, no),
          icons(element, topic),
          {
            label: 'Color',
            icon: 'palette',
            disabled: no,
            submenu: COLORS.map(color => ({
              label: titled(color),
              checked: color === topic.color,
              action: () => {
                run(d => setTopic(d, at, { color }));
              },
            })),
          },
        ]
      : [];
  };
  const segmentEntries = (at: number): MenuEntry[] => {
    const segment = doc.segments[at];
    const ring = doc.rings.findIndex(one => one.id === segment?.ring);
    const beside = segment ? segmentsOf(doc, segment.ring).findIndex(one => one.id === segment.id) : -1;
    return segment
      ? [
          renames(`s.${at}`, 'Rename Segment'),
          host.links.entry(item, segment.id, no),
          entry('Add Segment Beside It', 'plus', d => addSegment(d, ring, undefined, beside + 1), { typing: true }),
          {
            label: looking.ghosted.has(segment.id) ? 'Show Its Elements' : 'Ghost Its Elements',
            icon: 'eye',
            action: () => {
              look({ ghosted: toggled(looking.ghosted, segment.id) });
            },
          },
          removal('Delete Segment', [`s.${at}`], attached(structuredClone(doc) as ConfigDocument, `s.${at}`)),
        ]
      : [];
  };
  const ringEntries = (at: number): MenuEntry[] => {
    const ring = doc.rings[at];
    return ring
      ? [
          renames(`r.${at}`, 'Rename Ring'),
          host.links.entry(item, ring.id, no),
          entry('Add Segment', 'plus', d => addSegment(d, at), { typing: true }),
          entry('Add Ring Outside It', 'layers', d => addRing(d, undefined, at + 1), { typing: true }),
          {
            label: 'Hide Ring',
            icon: 'eye',
            action: () => {
              look({ hidden: toggled(looking.hidden, ring.id) });
            },
          },
          removal('Delete Ring', [`r.${at}`], attached(structuredClone(doc) as ConfigDocument, `r.${at}`)),
        ]
      : [];
  };
  const elementEntries = (at: number, within?: number): MenuEntry[] => {
    const one = doc.elements[at];
    const element = `e.${at}`;
    const here = within === undefined ? undefined : doc.topics[within];
    return one
      ? [
          renames(element),
          host.links.entry(item, one.id, no),
          icons(element, one),
          '-',
          {
            label: 'State',
            icon: STATE_SAID[one.state].icon,
            disabled: no,
            submenu: STATES.map(state => ({
              label: titled(STATE_SAID[state].label),
              checked: state === one.state,
              action: () => {
                run(d => setElement(d, at, { state }));
              },
            })),
          },
          {
            label: 'Topics That Rest on It',
            icon: 'share',
            disabled: no,
            submenu: doc.topics.map(topic => ({
              label: topic.name,
              checked: one.topics.includes(topic.id),
              disabled:
                one.topics.length === 1 && one.topics[0] === topic.id
                  ? 'An element rests in at least one topic.'
                  : null,
              action: () => {
                run(d => share(d, at, topic.id, !one.topics.includes(topic.id)));
              },
            })),
          },
          {
            label: 'Move To',
            icon: 'pie',
            disabled: no,
            submenu: placesOf(doc).map(place => ({
              label: placeNamed(doc, place.id),
              checked: place.id === one.in,
              action: () => {
                run(d => setElement(d, at, { in: place.id }));
              },
            })),
          },
          here && one.topics.length > 1
            ? entry(`Take Out of ${here.name}`, 'minus', d => share(d, at, here.id, false))
            : null,
          '-',
          removal('Delete', [element]),
        ]
      : [];
  };

  const of = (element: string, topic?: number): MenuEntry[] => {
    if (bridgeOf(element)) {
      return [{ heading: 'What two topics share is changed in the Topics of an element' }, ...offered()];
    }
    const place = placeOf(element);
    if (!place || idOfElement(doc, element) === undefined) {
      return [];
    }
    if (selecting.ids.length > 1 && selecting.on(element)) {
      return [removal(`Delete ${selecting.ids.length} Selected`, selecting.ids), ...offered()];
    }
    const own =
      place.what === 't'
        ? [
            ...topicEntries(place.at),
            '-' as const,
            removal('Delete Topic', [element], attached(structuredClone(doc) as ConfigDocument, element)),
          ]
        : place.what === 'r'
          ? ringEntries(place.at)
          : place.what === 's'
            ? segmentEntries(place.at)
            : place.what === 'e'
              ? elementEntries(place.at, topic)
              : [];
    return [...own, ...offered()];
  };
  const inWheel = (topic: number, place: string | undefined): MenuEntry[] => {
    const found = placeOf(place === undefined ? '' : (elementOfId(doc, place) ?? ''));
    const segment = found?.what === 's' ? doc.segments[found.at] : undefined;
    const ring = doc.rings.findIndex(one => one.id === (segment?.ring ?? place));
    return [
      ...topicEntries(topic, place),
      segment && found
        ? { label: `Segment ${segment.name}`, icon: 'pie', submenu: segmentEntries(found.at).filter(Boolean) }
        : null,
      ring >= 0
        ? { label: `Ring ${doc.rings[ring]?.name ?? ''}`, icon: 'layers', submenu: ringEntries(ring).filter(Boolean) }
        : null,
      '-',
      removal('Delete Topic', [`t.${topic}`], attached(structuredClone(doc) as ConfigDocument, `t.${topic}`)),
      ...offered(),
    ];
  };
  return { of, inWheel };
}
