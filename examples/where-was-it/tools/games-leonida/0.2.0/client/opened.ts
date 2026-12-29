/* What the page of Leonida Scout offers beside its view: the kinds of places and a height in the Toolbox, the ways to
   work on the map, and in the Properties what is known of the place, the height, the route or the question that is
   picked. */
import type { VNode } from 'preact';
import {
  choice,
  numbered,
  removes,
  selectEntry,
  type Shown,
  slid,
  type Tool,
  toolBy,
  typed,
} from '../../../../../core/client/portal/tool/kit';
import type { PropGroup, PropSheet, ToolboxGroup } from '../../../../../core/client/contract/types';
import type { Sheets } from '../../../../../core/client/contract/host-shell';
import { type ToolDocument, WIDTH } from '../document';
import { regionAt } from '../model/ask';
import { addRoute, remove, setHeight, setPlace, setRegion, setRoute, stopsOf, whole } from '../model/edits';
import { based } from '../model/based';
import { groundFor, heightAt } from '../model/ground';
import { baseOfItem } from './bases';
import { isKind, isSure, kindOf, KINDS, SURE } from '../model/kinds';
import { kmSaid } from '../model/shapes';
import { isBy, TRAVEL, travelBy, tripOf } from '../model/travel';
import { pic } from './pictures.tsx';
import { middleShown, spotUnder } from './stage';
import { askMap, HEIGHT_ENTRY, putOn, ROUTE_WAY, SHORE_WAY } from './use-map';

type Doc = Parameters<typeof whole>[0];
const PLACED = 'Click the map to put it there, or drag it onto the map.';
const offers: readonly ToolboxGroup[] = [
  {
    title: 'Add a Place',
    entries: KINDS.map(one => ({
      id: one.kind,
      label: one.name,
      drawing: pic(one.icon),
      colour: one.colour,
      hint: PLACED,
      draws: 'place' as const,
    })),
  },
  {
    title: 'Shape the Ground',
    entries: [
      {
        id: HEIGHT_ENTRY,
        label: 'Height',
        drawing: pic('mountain'),
        colour: 'purple',
        hint: 'Click the map where you know how high it is.',
        draws: 'place',
      },
    ],
  },
];
const ways: readonly ToolboxGroup[] = [
  {
    title: 'Tools',
    entries: [
      selectEntry(
        'Click a place to pick it, drag it to move it. Drag the map with the right button, zoom with the wheel.',
      ),
      {
        id: ROUTE_WAY,
        label: 'Route',
        drawing: pic('route'),
        colour: 'amber',
        key: 'R',
        hint: 'Click the places to go along, one after the other, then choose how to travel.',
      },
      {
        id: SHORE_WAY,
        label: 'Shore',
        icon: 'pen',
        colour: 'cyan',
        key: 'S',
        hint: 'Drag a point of a shore to where the land ends.',
      },
    ],
  },
];
const km = (doc: ToolDocument, steps: number): string => kmSaid((steps * doc.wide) / WIDTH);

function sheetOf(held: Doc, element: string, { change, locked, item }: Sheets<ToolDocument>): PropSheet | null {
  const doc = whole(held);
  const base = baseOfItem(item.id);
  const ground = groundFor(based(doc, base));
  const ask = (question: string) => (): void => {
    askMap(item.id, question);
  };
  const place = doc.places.find(one => one.id === element);
  if (place) {
    const { id } = place;
    const kind = kindOf(place.kind);
    const set = (to: Parameters<typeof setPlace>[2]): void =>
      void change(now => {
        setPlace(now, id, to);
      });
    return {
      icon: 'pin',
      colour: kind.colour,
      title: place.name,
      subtitle: `${kind.name} in ${regionAt(doc.regions, place.at)?.name ?? 'no part'}, ${Math.round(heightAt(ground, place.at))} m high`,
      groups: [
        [
          'Place',
          [
            [
              'Name',
              typed(
                place.name,
                name => {
                  if (name.trim()) {
                    set({ name: name.trim() });
                  }
                },
                locked,
              ),
            ],
            [
              'Kind',
              choice(
                place.kind,
                KINDS.map(one => [one.kind, one.name]),
                to => {
                  if (isKind(to)) {
                    set({ kind: to });
                  }
                },
                locked,
              ),
            ],
            [
              'How sure',
              choice(
                place.sure,
                Object.entries(SURE),
                to => {
                  if (isSure(to)) {
                    set({ sure: to });
                  }
                },
                locked,
              ),
            ],
            [
              'When',
              choice(
                place.when ?? 'always',
                [
                  ['always', 'Always'],
                  ['day', 'By day'],
                  ['night', 'At night'],
                ],
                to => {
                  set({ when: to === 'day' || to === 'night' ? to : undefined });
                },
                locked,
              ),
            ],
            [
              'Stars',
              slid(
                place.stars ?? 0,
                0,
                5,
                1,
                stars => {
                  set({ stars: stars || undefined });
                },
                locked,
              ),
            ],
          ],
        ],
        [
          'What Is Known',
          [
            [
              'Note',
              typed(
                place.note ?? '',
                note => {
                  set({ note: note.trim() || undefined });
                },
                locked,
                true,
              ),
            ],
            [
              'Tags',
              typed(
                (place.tags ?? []).join(', '),
                tags => {
                  set({
                    tags: tags
                      .split(',')
                      .map(one => one.trim())
                      .filter(Boolean),
                  });
                },
                locked,
              ),
            ],
            [
              'Stands tall',
              numbered(
                String(place.tall ?? ''),
                tall => {
                  set({ tall: Number(tall) > 0 ? Number(tall) : undefined });
                },
                locked,
                { min: 0, max: 1000, unit: 'm' },
              ),
            ],
            [
              'Found by',
              typed(
                place.by ?? '',
                by => {
                  set({ by: by.trim() || undefined });
                },
                locked,
              ),
            ],
          ],
        ],
        [
          'Ask from Here',
          [
            ['', { action: 'What Can I See from Here', icon: 'eye', run: ask(`sees:"${place.name}"`) }],
            ['', { action: 'What Is near Here', icon: 'target', run: ask(`near:"${place.name}"<2`) }],
          ],
        ],
        removes(
          'Place',
          () =>
            void change(now => {
              remove(now, [id]);
            }, ''),
          locked,
        ),
      ],
    };
  }
  const height = doc.heights.find(one => one.id === element);
  if (height) {
    const { id } = height;
    return {
      icon: 'chart',
      colour: 'purple',
      title: `${height.meters} m`,
      subtitle: `Height in ${regionAt(doc.regions, height.at)?.name ?? 'no part'}`,
      groups: [
        [
          'Height',
          [
            [
              'Meters',
              numbered(
                String(height.meters),
                to => {
                  if (to !== '') {
                    void change(now => {
                      setHeight(now, id, { meters: Math.max(0, Number(to)) });
                    });
                  }
                },
                locked,
                { min: 0, max: 5000, step: 10, unit: 'm' },
              ),
            ],
            [
              'How sure',
              choice(
                height.sure,
                Object.entries(SURE),
                to => {
                  if (isSure(to)) {
                    void change(now => {
                      setHeight(now, id, { sure: to });
                    });
                  }
                },
                locked,
              ),
            ],
          ],
        ],
        [
          'Ask from Here',
          [['', { action: 'Where Is It Higher', icon: 'search', run: ask(`height>${height.meters}`) }]],
        ],
        removes(
          'Height',
          () =>
            void change(now => {
              remove(now, [id]);
            }, ''),
          locked,
        ),
      ],
    };
  }
  const route = doc.routes.find(one => one.id === element);
  if (route) {
    const { id } = route;
    const trip = tripOf(ground, route.by, stopsOf(doc, route), base);
    return {
      icon: 'flow',
      colour: 'amber',
      title: route.name,
      subtitle: `${kmSaid(trip.km)}, about ${Math.max(1, Math.round(trip.minutes))} min, ${trip.climbs} m up`,
      groups: [
        [
          'Route',
          [
            [
              'Name',
              typed(
                route.name,
                name => {
                  if (name.trim()) {
                    void change(now => {
                      setRoute(now, id, { name: name.trim() });
                    });
                  }
                },
                locked,
              ),
            ],
            [
              'Travel',
              choice(
                route.by,
                TRAVEL.map(one => [one.by, one.name]),
                to => {
                  if (isBy(to)) {
                    void change(now => {
                      setRoute(now, id, { by: to });
                    });
                  }
                },
                locked,
              ),
            ],
          ],
        ],
        [
          'Stops',
          route.stops.map((stop, at) => [
            String(at + 1),
            doc.places.find(one => one.id === stop.place)?.name ?? 'A place that is gone',
          ]),
        ],
        removes(
          'Route',
          () =>
            void change(now => {
              remove(now, [id]);
            }, ''),
          locked,
        ),
      ],
    };
  }
  const region = doc.regions.find(one => one.id === element);
  if (region) {
    const { id } = region;
    return {
      icon: 'globe',
      colour: 'teal',
      title: region.name,
      subtitle: `Part of the state, about ${km(doc, region.reach * 2)} across`,
      groups: [
        [
          'Part',
          [
            [
              'Name',
              typed(
                region.name,
                name => {
                  if (name.trim()) {
                    void change(now => {
                      setRegion(now, id, { name: name.trim() });
                    });
                  }
                },
                locked,
              ),
            ],
            [
              'Reach',
              numbered(
                String(region.reach),
                to => {
                  if (Number(to) > 0) {
                    void change(now => {
                      setRegion(now, id, { reach: Number(to) });
                    });
                  }
                },
                locked,
                { min: 10, max: 1000, step: 10 },
              ),
            ],
          ],
        ],
        ['Ask from Here', [['', { action: 'What Is in This Part', icon: 'search', run: ask(`in:"${region.name}"`) }]]],
        removes(
          'Part',
          () =>
            void change(now => {
              remove(now, [id]);
            }, ''),
          locked,
        ),
      ],
    };
  }
  const question = doc.questions.find(one => one.id === element);
  if (question) {
    const { id } = question;
    return {
      icon: 'search',
      colour: 'blue',
      title: question.name,
      subtitle: 'A question that is kept',
      groups: [
        [
          'Question',
          [
            [
              'Name',
              typed(
                question.name,
                name => {
                  if (name.trim()) {
                    void change(now => {
                      const one = now.questions.find(kept => kept.id === id);
                      if (one) {
                        one.name = name.trim();
                      }
                    });
                  }
                },
                locked,
              ),
            ],
            [
              'Asks',
              typed(
                question.ask,
                to => {
                  if (to.trim()) {
                    void change(now => {
                      const one = now.questions.find(kept => kept.id === id);
                      if (one) {
                        one.ask = to.trim();
                      }
                    });
                  }
                },
                locked,
                true,
              ),
            ],
            ['', { action: 'Ask It', icon: 'play', run: ask(question.ask) }],
          ],
        ],
        removes(
          'Question',
          () =>
            void change(now => {
              remove(now, [id]);
            }, ''),
          locked,
        ),
      ],
    };
  }
  return null;
}
/* what several places have in common: a route goes along them */
function several(held: Doc, elements: readonly string[], { change, locked }: Sheets<ToolDocument>): PropGroup[] {
  const places = whole(held).places.filter(one => elements.includes(one.id));
  if (locked || places.length < 2) {
    return [];
  }
  return [
    [
      `Go along These ${places.length} Places`,
      TRAVEL.map(one => [
        '',
        {
          action: travelBy(one.by).name,
          icon: 'flow',
          run: () => {
            let made = '';
            void change(
              now => {
                made = addRoute(
                  now,
                  places.map(place => place.id),
                  one.by,
                ).id;
              },
              () => made,
            );
          },
        },
      ]),
    ],
  ];
}

export const viewWith = ({ View }: { View: (shown: Shown<ToolDocument>) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<ToolDocument>({
      View,
      empty: () => whole(null),
      onto: 'the map',
      ways,
      offers,
      search: 'Search kinds of places',
      /* what is dropped on the map goes where it was let go; what is added otherwise, in the middle of what shows */
      add: (doc, { entry, dropped }) => {
        const at = (dropped && spotUnder(dropped.x, dropped.y)) ?? middleShown() ?? [WIDTH / 2, WIDTH / 2];
        return putOn(doc, entry, at);
      },
      selection: {
        all: doc => whole(doc as ToolDocument).places.map(one => one.id),
        remove: (doc, elements) => {
          remove(doc, elements);
        },
        several: (doc, elements, sheets) => several(doc as ToolDocument, elements, sheets),
      },
      sheet: (doc, element, sheets) => sheetOf(doc as ToolDocument, element, sheets),
    }),
  );
