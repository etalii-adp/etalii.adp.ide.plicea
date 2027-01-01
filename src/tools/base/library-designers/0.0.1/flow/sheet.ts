/* What the Properties say of what is chosen in a diagram of steps: a step, or an arrow between two, each part of it
   changed there. */
import {
  choice,
  numbered,
  removes,
  typed,
  type Choice,
  type DeepReadonly,
  type PropSheet,
  type Sheets,
} from '../../../../../core/client/portal/tool/kit';
import { nth } from '../../../../../core/platform/present';
import type { FlowDocument, StepFlag, StepKind } from './document';
import { arrowAt, connect, disconnect, removeElements, setStep, stepAt, type StepChange } from './edits';

const MARKS: readonly Choice[] = [
  ['', 'Nothing'],
  ['new', 'New'],
  ['err', 'It has an error'],
];

type Sheet = (doc: DeepReadonly<FlowDocument>, element: string, sheets: Sheets<FlowDocument>) => PropSheet | null;

const removal = (what: string, element: string, { change, locked }: Sheets<FlowDocument>) =>
  removes(
    what,
    () =>
      void change(now => {
        removeElements(now, [element]);
      }, ''),
    locked,
  );

/* the steps of a diagram as a list offers them */
const stepsOf = (doc: DeepReadonly<FlowDocument>, wanted: (at: number) => boolean): Choice[] =>
  doc.nodes.flatMap((step, at) => (wanted(at) ? [[String(at), step.n] as const] : []));

const arrowSheet = (
  doc: DeepReadonly<FlowDocument>,
  at: number,
  element: string,
  sheets: Sheets<FlowDocument>,
): PropSheet => {
  const { change, locked } = sheets;
  const [from, to] = nth(doc.edges, at);
  const lead = (start: number, end: number): void =>
    void change(now => {
      connect(now, start, end, at);
    }, element);
  return {
    icon: 'relation',
    title: `${doc.nodes[from]?.n ?? '?'} → ${doc.nodes[to]?.n ?? '?'}`,
    subtitle: 'Arrow',
    groups: [
      [
        'Arrow',
        [
          [
            'From',
            choice(
              String(from),
              stepsOf(doc, one => one !== to),
              value => {
                lead(Number(value), to);
              },
              locked,
            ),
          ],
          [
            'To',
            choice(
              String(to),
              stepsOf(doc, one => one !== from),
              value => {
                lead(from, Number(value));
              },
              locked,
            ),
          ],
        ],
      ],
      removal('arrow', element, sheets),
    ],
  };
};

/** The sheet of an element of a diagram whose steps are of these types. */
export const flowSheet =
  (types: readonly StepKind[]): Sheet =>
  (doc, element, sheets) => {
    const arrow = arrowAt(doc, element);
    if (arrow !== undefined) {
      return arrowSheet(doc, arrow, element, sheets);
    }
    const at = stepAt(doc, element);
    if (at === undefined) {
      return null;
    }
    const { change, locked } = sheets;
    const step = nth(doc.nodes, at);
    const set = (to: StepChange): void =>
      void change(now => {
        setStep(now, at, to);
      }, element);
    const text = (value: string | undefined, of: (value: string) => StepChange, long = false) =>
      typed(
        value ?? '',
        to => {
          set(of(to));
        },
        locked,
        long,
      );
    const ahead = doc.edges.filter(edge => edge[0] === at).map(edge => edge[1]);
    const behind = doc.edges.filter(edge => edge[1] === at).map(edge => edge[0]);
    const joined = (others: readonly number[], ends: (other: number) => readonly [number, number]) => ({
      many: stepsOf(doc, one => others.includes(one)),
      options: stepsOf(doc, one => one !== at && !others.includes(one)),
      add: (other: string) =>
        void change(now => {
          connect(now, ...ends(Number(other)));
        }, element),
      remove: (other: string) =>
        void change(now => {
          disconnect(now, ...ends(Number(other)));
        }, element),
      lock: locked,
    });
    return {
      icon: 'flow',
      title: step.n,
      subtitle: `${step.t} step`,
      groups: [
        [
          'Step',
          [
            ['Name', text(step.n, name => ({ name }))],
            [
              'Type',
              choice(
                step.t,
                [...new Set([step.t, ...types])],
                type => {
                  set({ type: type as StepKind });
                },
                locked,
              ),
            ],
            ['What it does', text(step.about, about => ({ about }), true)],
            [
              'Marked as',
              choice(
                step.f ?? '',
                MARKS,
                mark => {
                  set({ mark: mark as StepFlag | '' });
                },
                locked,
              ),
            ],
          ],
        ],
        [
          'Behavior',
          [
            ['On error', text(step.onError, onError => ({ onError }))],
            [
              'Retries',
              numbered(
                step.retries === undefined ? '' : String(step.retries),
                retries => {
                  set({ retries: retries === '' ? undefined : Math.max(0, Math.round(Number(retries))) });
                },
                locked,
                { min: 0, step: 1 },
              ),
            ],
            ['Timeout', text(step.timeout, timeout => ({ timeout }))],
          ],
        ],
        [
          'Order',
          [
            ['Comes after', joined(behind, other => [other, at])],
            ['Leads to', joined(ahead, other => [at, other])],
          ],
        ],
        removal('step', element, sheets),
      ],
    };
  };
