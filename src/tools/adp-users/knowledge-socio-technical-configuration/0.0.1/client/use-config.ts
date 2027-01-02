/* What the page of a socio-technical configuration keeps and works out before it is drawn: what every diagram does
   (useDiagram), how this page looks at it (looking.ts), and where everything stands. */
import { useState } from 'preact/hooks';
import {
  type DeepReadonly,
  type Diagram,
  type MenuEntry,
  useDiagram,
} from '../../../../../core/client/portal/tool/kit';
import type { ConfigDocument } from '../document';
import { addRing, addTopic, arrange, setTopic } from '../format/operations';
import { type Bridge, alikeTo, bridgeOf, bridgesOf, idOfElement, placeIn, placeOf } from '../format/parts';
import { type Finding, findingsOf } from '../format/findings';
import { type Laid, laidOut, middlesOf } from './layout';
import { type Looking, lookAt, narrowed, stays, useLooking } from './looking';
import type { ConfigShown } from './opened';

type Config = DeepReadonly<ConfigDocument>;

export interface ConfigState extends Diagram<ConfigDocument, Finding> {
  readonly looking: Looking;
  readonly look: (to: Partial<Looking>) => void;
  /* an element that is dragged to another wheel or segment: where the pointer is on the page, and what letting go
     there does */
  readonly carried: Carried | null;
  readonly carry: (to: Carried | null) => void;
  /* the menu of the configuration as a whole */
  readonly everything: () => MenuEntry[];
}
export interface Carried {
  readonly x: number;
  readonly y: number;
  readonly name: string;
  readonly does: string;
}
/** What is drawn of a configuration at this moment. */
export interface ConfigDrawn {
  readonly doc: Config;
  readonly laid: Laid;
  readonly bridges: readonly Bridge[];
  /* the places of the elements that stay as they are; the others are ghosted */
  readonly alive: ReadonlySet<number>;
  /* the places of the topics that stay: every one, unless something is searched for or ghosted */
  readonly topics: ReadonlySet<number>;
  /* the ids of the elements that are selected, and of those said to look like one of them */
  readonly chosen: ReadonlySet<string>;
  readonly alike: ReadonlySet<string>;
  /* the two topics of the bridge that is selected, by their ids */
  readonly pair: readonly string[];
}

/** Works out what is drawn of a configuration as it is at this moment. */
export function drawnOf(doc: Config, state: Pick<ConfigState, 'looking' | 'selecting'>): ConfigDrawn {
  const { looking, selecting } = state;
  const alive = new Set(doc.elements.flatMap((one, at) => (stays(doc, looking, one) ? [at] : [])));
  const any = narrowed(looking);
  const chosen = new Set(
    selecting.ids.flatMap(element => (placeOf(element)?.what === 'e' ? (idOfElement(doc, element) ?? []) : [])),
  );
  const bridge = selecting.ids.map(bridgeOf).find(Boolean);
  return {
    doc,
    laid: laidOut(doc, looking.hidden),
    bridges: bridgesOf(doc),
    alive,
    topics: new Set(
      doc.topics.flatMap((topic, at) =>
        !any || doc.elements.some((one, place) => alive.has(place) && one.topics.includes(topic.id)) ? [at] : [],
      ),
    ),
    chosen,
    alike: new Set([...chosen].flatMap(id => alikeTo(doc, id)).filter(id => !chosen.has(id))),
    pair: bridge ? bridge.flatMap(at => doc.topics[at]?.id ?? []) : [],
  };
}

/** The state of a configuration that is open: what every diagram has, and how it is looked at. */
export function useConfigState(shown: ConfigShown): ConfigState {
  const looking = useLooking(shown.item.id);
  const [carried, carry] = useState<Carried | null>(null);
  const diagram = useDiagram<ConfigDocument, Finding>(shown, {
    name: 'The socio-technical configuration',
    field: '.stc-edit',
    /* a wheel is dragged by the name of its topic: one that stood in the circle gets a place of its own */
    mover: (element, doc) =>
      placeIn('t', element) < 0 || !doc
        ? undefined
        : {
            by: (changed, dx, dy) => {
              const at = placeIn('t', element);
              const laid = laidOut(changed, looking.hidden);
              const from = middlesOf(changed, laid.radius)[at];
              if (from) {
                setTopic(changed, at, { x: from.x + dx, y: from.y + dy });
              }
            },
          },
    idOf: idOfElement,
    findings: findingsOf,
  });
  const entry = (label: string, icon: string, run: () => void): MenuEntry => ({
    label,
    icon,
    disabled: diagram.no,
    action: run,
  });
  return {
    ...diagram,
    looking,
    carried,
    carry,
    look: to => {
      lookAt(shown.item.id, to);
    },
    everything: () => [
      entry('Add Topic', 'plus', () => {
        diagram.run(d => addTopic(d), true);
      }),
      entry('Add Ring', 'layers', () => {
        diagram.run(d => addRing(d), true);
      }),
      '-',
      entry('Arrange in a Circle', 'sort', () => {
        diagram.run(arrange);
      }),
      ...diagram.noteEntries(),
      ...diagram.offered(),
    ],
  };
}
