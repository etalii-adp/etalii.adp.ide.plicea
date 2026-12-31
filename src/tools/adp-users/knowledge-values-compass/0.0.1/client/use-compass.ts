/* What the page of a values compass keeps and works out before it is drawn: what every diagram does (useDiagram), which
   two values are asked about, which virtue is thought through, and where every value stands. Which question shows is of
   this page alone, so that two people can answer different ones at once. */
import {
  type DeepReadonly,
  type Diagram,
  type MenuEntry,
  type Shown,
  type Together,
  useDiagram,
} from '../../../../../core/client/portal/tool/kit';
import { useRef, useState } from 'preact/hooks';
import type { CompassDocument } from '../document';
import { addValue, idOfElement, startOver } from '../format/operations';
import {
  type Contradiction,
  type Pair,
  type Progress,
  type Standing,
  contradictionsOf,
  progressOf,
  standingsOf,
  topOf,
} from '../format/standing';
import { resultOf } from '../format/result';
import { type Finding, findingsOf } from '../format/findings';
import { type Laid, laidOut } from './layout';
import { type Answer, answer } from './asking/answers';

/** What lies above the compass: the questions, the virtues, or nothing. */
export type Panel = 'compare' | 'reflect' | 'none';
export type CompassShown = Shown<CompassDocument> & { together?: Together | undefined };
export interface CompassState extends Diagram<CompassDocument, Finding> {
  readonly panel: Panel;
  readonly show: (panel: Panel) => void;
  /* asks about two values, whatever was answered before */
  readonly ask: (pair: Pair | null) => void;
  readonly asking: Asking;
  /* which of the most valued is thought through, by its place among them */
  readonly virtue: number;
  readonly toVirtue: (at: number) => void;
  readonly legend: boolean;
  readonly showLegend: (open: boolean) => void;
  readonly copied: boolean;
  readonly copy: () => void;
  /* the menu of the compass as a whole, where a value is added in a direction */
  readonly everything: (place?: number) => MenuEntry[];
}
export interface Asking {
  /* the two values the page asks about; nothing where all is answered */
  readonly pair: Pair | null;
  /* whether they were answered before, and are asked again */
  readonly again: boolean;
  readonly answer: (given: Answer) => void;
  readonly skip: () => void;
  /* back to the question that was answered before this one; nothing where there is none */
  readonly back: (() => void) | null;
}
/** What is drawn of a compass. */
export interface CompassDrawn {
  readonly doc: DeepReadonly<CompassDocument>;
  readonly standings: readonly Standing[];
  readonly standingOf: ReadonlyMap<string, Standing>;
  readonly progress: Progress;
  readonly contradictions: readonly Contradiction[];
  /* the ids of the comparisons that are part of a contradiction */
  readonly against: ReadonlySet<string>;
  readonly laid: Laid;
  /* the ids of what belongs to what is selected; nothing where nothing is */
  readonly near: ReadonlySet<string> | null;
  /* the most valued, that are thought through as virtues, and the one that is now */
  readonly top: readonly string[];
  readonly virtue: string | undefined;
  /* the ids of the values the panel is about */
  readonly about: ReadonlySet<string>;
}

/* a press this soon after another question appeared was meant for the one before it */
const TOO_SOON = 250;

/* the questions, one after the other */
function useAsking({ change, locked }: CompassShown, doc: DeepReadonly<CompassDocument> | null) {
  const [asked, ask] = useState<Pair | null>(null);
  const [before, setBefore] = useState<readonly Pair[]>([]);
  const since = useRef(0);
  const known = (pair: Pair): boolean => pair.every(id => doc?.values.some(value => value.id === id));
  const progress = doc && progressOf(doc);
  const again = !!asked && known(asked);
  const pair = asked && again ? asked : (progress?.open[0] ?? null);
  const done = before.filter(known);
  const go = (record: (doc: CompassDocument) => string): void => {
    if (!pair || locked || performance.now() - since.current < TOO_SOON) {
      return;
    }
    since.current = performance.now();
    setBefore([...done, pair]);
    void change(d => void record(d)).finally(() => {
      ask(null);
    });
  };
  const last = done.at(-1);
  return {
    ask,
    any: done.length > 0 || again,
    asking: {
      pair,
      again,
      answer: (given: Answer) => {
        go(d => (pair ? answer(d, pair[0], pair[1], given) : ''));
      },
      skip: () => {
        /* what was answered before stays answered */
        if (again && !progress?.skipped.some(one => pair && one.every(id => pair.includes(id)))) {
          ask(null);
          return;
        }
        go(d => (pair ? answer(d, pair[0], pair[1], 'skipped') : ''));
      },
      back: last
        ? () => {
            setBefore(done.slice(0, -1));
            ask(last);
          }
        : null,
    } satisfies Asking,
  };
}

/** What the page of a values compass keeps. */
export function useCompassState(shown: CompassShown): CompassState {
  const [chosen, show] = useState<Panel | null>(null);
  const [virtue, toVirtue] = useState(0);
  const [legend, showLegend] = useState(false);
  const [copied, setCopied] = useState(false);
  const { host, item, locked } = shown;
  const diagram = useDiagram<CompassDocument, Finding>(shown, {
    name: 'The values compass',
    field: '.vc-edit',
    idOf: idOfElement,
    findings: findingsOf,
  });
  const { doc, no, run } = diagram;
  const { ask, asking, any } = useAsking(shown, doc);
  /* the questions show by themselves where there is something to ask, until a person chooses */
  const panel = locked ? 'none' : (chosen ?? (any || asking.pair ? 'compare' : 'none'));
  const copy = (): void => {
    if (!doc) {
      return;
    }
    navigator.clipboard.writeText(resultOf(doc, item.name)).then(
      () => {
        setCopied(true);
        setTimeout(() => {
          setCopied(false);
        }, 2000);
      },
      () => {
        host.problems.failed(item, 'The ranking could not be put on the clipboard.');
      },
    );
  };
  const everything = (place?: number): MenuEntry[] => [
    {
      label: 'Add Value',
      icon: 'compass',
      disabled: no,
      action: () => {
        run(d => addValue(d, undefined, place), true);
      },
    },
    ...(doc?.values.length
      ? ([
          '-',
          {
            label: 'Compare Values',
            icon: 'relation',
            disabled: no,
            action: () => {
              show('compare');
            },
          },
          {
            label: 'Reflect on the Most Valued',
            icon: 'user',
            disabled: no,
            action: () => {
              show('reflect');
            },
          },
          { label: 'Copy Ranking', icon: 'copy', action: copy },
          {
            label: 'Start Over',
            sub: 'Takes every comparison away and keeps the values',
            icon: 'history',
            disabled: no ?? (doc.comparisons.length ? null : 'There is no comparison to take away.'),
            action: () => {
              ask(null);
              show('compare');
              run(startOver);
            },
          },
        ] satisfies MenuEntry[])
      : []),
    ...diagram.noteEntries(),
    ...diagram.offered(),
  ];
  return {
    ...diagram,
    panel,
    show,
    ask: pair => {
      ask(pair);
      show('compare');
    },
    asking,
    virtue,
    toVirtue,
    legend,
    showLegend,
    copied,
    copy,
    everything,
  };
}

/* the ids of what belongs to what is selected */
function nearOf(doc: DeepReadonly<CompassDocument>, { selecting }: CompassState): Set<string> | null {
  const ids = new Set(selecting.ids.flatMap(one => idOfElement(doc, one) ?? []));
  if (!ids.size) {
    return null;
  }
  const near = new Set(ids);
  for (const one of doc.comparisons) {
    if ([one.id, one.from, one.to].some(id => ids.has(id))) {
      [one.id, one.from, one.to].forEach(id => near.add(id));
    }
  }
  return near;
}

/** Works out what is drawn of a compass as it is at this moment. */
export function drawnOf(doc: DeepReadonly<CompassDocument>, state: CompassState): CompassDrawn {
  const standings = standingsOf(doc);
  const contradictions = contradictionsOf(doc);
  const top = topOf(doc);
  const virtue = top[Math.min(state.virtue, top.length - 1)];
  const { panel, asking } = state;
  return {
    doc,
    standings,
    standingOf: new Map(standings.map(one => [one.id, one])),
    progress: progressOf(doc),
    contradictions,
    against: new Set(contradictions.flatMap(one => one.comparisons.map(part => part.id))),
    laid: laidOut(doc, standings),
    near: nearOf(doc, state),
    top,
    virtue,
    about: new Set(panel === 'compare' ? asking.pair : panel === 'reflect' && virtue ? [virtue] : []),
  };
}
