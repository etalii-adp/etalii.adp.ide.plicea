/* What the page of a tension graph keeps and works out before it is drawn: what every diagram does (useDiagram), what
   is dragged on the wheel at this moment, how the graph moves, and who is satisfied where the values are now. */
import {
  type DeepReadonly,
  type Diagram,
  type MenuEntry,
  type Shown,
  type Together,
  useDiagram,
} from '../../../../../core/client/portal/tool/kit';
import type { RefObject } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { TensionDocument } from '../document';
import { addParty, addValue, idOfElement, keepAttempt, nudge, placeOf, settingsOf, tidy } from '../format/operations';
import { type Judged, followersOf, judged, roomsOf, settled } from '../format/tension';
import { type Finding, findingsOf } from '../format/findings';
import { type Wheel, laidOut } from './layout';
import { type Movement, useMovement } from './moving';

/** Something that is dragged along its spoke at this moment, and where it is: a value, or what a wish wants. */
export interface Pulled {
  readonly element: string;
  readonly at: number;
}
export type TensionShown = Shown<TensionDocument> & { together?: Together | undefined };
export interface TensionState extends Diagram<TensionDocument, Finding> {
  readonly movement: Movement;
  readonly pulled: Pulled | null;
  readonly pull: (to: Pulled | null) => void;
  /* moves a value, or what a wish wants, by its id, as the arrow keys do */
  readonly nudge: (id: string, by: number) => void;
  /* whether every influence shows, and not only those of what is selected */
  readonly influences: boolean;
  readonly showInfluences: (all: boolean) => void;
  readonly legend: boolean;
  readonly showLegend: (open: boolean) => void;
  /* the menu of the graph as a whole, where a value is added at a place round the wheel */
  readonly everything: (place?: number) => MenuEntry[];
}
/** What is drawn of a graph. */
export interface TensionDrawn {
  readonly doc: DeepReadonly<TensionDocument>;
  readonly wheel: Wheel;
  readonly judge: Judged;
  readonly followers: ReadonlySet<string>;
  /* the values that are decided, and how near each is to giving way, from 0 to 100 */
  readonly decided: ReadonlySet<string>;
  readonly loads: ReadonlyMap<string, number>;
  /* the room each wish gives now */
  readonly rooms: ReadonlyMap<string, number>;
  readonly heard: string | null;
  /* how the values are set in the attempt that is selected */
  readonly peek: ReadonlyMap<string, number> | null;
  /* the ids of what belongs to what is selected; nothing where nothing is */
  readonly near: ReadonlySet<string> | null;
}

/** What the page of a tension graph keeps. */
export function useTensionState(shown: TensionShown): TensionState {
  const [influences, showInfluences] = useState(false);
  const [legend, showLegend] = useState(false);
  const [pulled, pull] = useState<Pulled | null>(null);
  const diagram = useDiagram<TensionDocument, Finding>(shown, {
    name: 'The tension graph',
    field: '.tg-edit',
    busy: pulled !== null,
    idOf: idOfElement,
    findings: findingsOf,
  });
  const movement = useMovement(diagram.doc);
  const add = (label: string, icon: string, operation: (doc: TensionDocument) => string): MenuEntry => ({
    label,
    icon,
    disabled: diagram.no,
    action: () => {
      diagram.run(operation, true);
    },
  });
  const everything = (place?: number): MenuEntry[] => {
    const some = !!diagram.doc?.values.length;
    return [
      add('Add Value', 'target', doc => addValue(doc, undefined, place)),
      add('Add Party', 'user', doc => addParty(doc)),
      add('Add Need', 'flag', doc => addParty(doc, true)),
      ...(some
        ? ([
            '-',
            add('Keep Attempt', 'clip', doc => keepAttempt(doc)),
            {
              label: 'Tidy Up',
              icon: 'sort',
              disabled: diagram.no,
              action: () => {
                diagram.run(tidy);
              },
            },
            {
              label: influences ? 'Hide Influences' : 'Show All Influences',
              icon: 'relation',
              action: () => {
                showInfluences(!influences);
              },
            },
          ] satisfies MenuEntry[])
        : []),
      ...diagram.noteEntries(),
      ...diagram.offered(),
    ];
  };
  return {
    ...diagram,
    movement,
    pulled,
    pull,
    nudge: useNudge(shown),
    influences,
    showInfluences,
    legend,
    showLegend,
    everything,
  };
}

/* Moves by the arrow keys, one after the other: a key that is pressed again while the change of the one before it is
   made adds to what is made next, as two changes of one value meant for the same document would come to one. */
function useNudge({ change }: TensionShown): TensionState['nudge'] {
  const [made, again] = useState(0);
  const going = useRef(false);
  const left = useRef<{ id: string; by: number } | null>(null);
  const send = (): void => {
    const next = left.current;
    if (going.current || !next) {
      return;
    }
    left.current = null;
    going.current = true;
    void change(d => {
      nudge(d, next.id, next.by);
    }).finally(() => {
      going.current = false;
      again(count => count + 1);
    });
  };
  useEffect(send, [made]);
  return (id, by) => {
    left.current = { id, by: by + (left.current?.id === id ? left.current.by : 0) };
    send();
  };
}

/** The list of attempts lies outside the wheel, where the page of a diagram does not look for the field of a name: this
    selects what is in the field once an attempt is renamed. */
export function useNameIn({ renaming }: TensionState): RefObject<HTMLElement | null> {
  const list = useRef<HTMLElement>(null);
  const naming = renaming?.startsWith('a.') ?? false;
  useLayoutEffect(() => {
    if (naming) {
      list.current?.querySelector('input')?.select();
    }
  }, [naming]);
  return list;
}

/* the document with what is dragged where the pointer has it */
function pulledDoc(doc: DeepReadonly<TensionDocument>, pulled: Pulled | null): DeepReadonly<TensionDocument> {
  const place = pulled && placeOf(pulled.element);
  if (!place) {
    return doc;
  }
  return place.what === 'v'
    ? { ...doc, values: doc.values.map((one, at) => (at === place.at ? { ...one, at: pulled.at } : one)) }
    : { ...doc, wishes: doc.wishes.map((one, at) => (at === place.at ? { ...one, wants: pulled.at } : one)) };
}
/* the ids of what belongs to what is selected: a value and a party with their wishes and what those join */
function nearOf(doc: DeepReadonly<TensionDocument>, selected: readonly string[]): Set<string> | null {
  const ids = new Set(selected.filter(one => !one.startsWith('a.')).flatMap(one => idOfElement(doc, one) ?? []));
  if (!ids.size) {
    return null;
  }
  const near = new Set(ids);
  for (const wish of doc.wishes) {
    if ([wish.id, wish.party, wish.value].some(id => ids.has(id))) {
      [wish.id, wish.party, wish.value].forEach(id => near.add(id));
    }
  }
  for (const one of doc.influences) {
    if ([one.id, one.from, one.to].some(id => ids.has(id))) {
      [one.id, one.from, one.to].forEach(id => near.add(id));
    }
  }
  return near;
}

/** Works out what is drawn of a graph as it is at this moment. */
export function drawnOf(
  doc: DeepReadonly<TensionDocument>,
  { movement: { now }, pulled, selecting }: TensionState,
): TensionDrawn {
  const drawn = pulledDoc(doc, pulled);
  const rooms = now ? roomsOf(drawn, now) : new Map(doc.wishes.map(wish => [wish.id, wish.room] as const));
  const one = selecting.ids.length === 1 ? placeOf(selecting.ids[0] ?? '') : undefined;
  const attempt = one?.what === 'a' ? doc.attempts[one.at] : undefined;
  return {
    doc: drawn,
    wheel: laidOut(drawn),
    judge: judged(drawn, now ? now.at : settled(drawn), rooms),
    followers: followersOf(drawn),
    decided: now ? now.decided : new Set(doc.values.filter(value => value.decided).map(value => value.id)),
    loads: now?.load ?? new Map(),
    rooms,
    heard: now?.heard ?? null,
    peek: attempt ? settled(doc, settingsOf(attempt)) : null,
    near: nearOf(doc, selecting.ids),
  };
}
