/* What the template flow.tsx works out without markup: its types, its constants, and what a person does on the diagram.
   The template holds only what is drawn. */
import {
  addsToSelection,
  curve,
  namedControls,
  onPlane,
  relate,
  thingAt,
  useDiagram,
  type Diagram,
  type DiagramShown,
  type DeepReadonly,
  type Item,
  type NamedControls,
  type PlaneBox,
  type Shown,
  type ToolHost,
} from '../../../../../core/client/portal/tool/kit';
import type { VNode } from 'preact';
import { nth } from '../../../../../core/platform/present';
import { emptyFlow, type FlowDocument, type Step, type StepKind } from './document';
import { arrowAt, arrowElement, connect, keyOfStep, removeElements, setStep, stepAt, stepElement } from './edits';

/* the color of each type of step */
export const TYPE_COLORS: Record<StepKind, string> = {
  Source: 'teal',
  Validate: 'yellow',
  Transform: 'blue',
  Map: 'purple',
  Sink: 'green',
  Stage: 'blue',
  Gate: 'orange',
  Deploy: 'red',
  Test: 'green',
};

/* the grid of the diagram: how large a step is, how far the places are apart, and the margin around them */
export const GRID = { stepWidth: 160, stepHeight: 48, columnWidth: 200, rowHeight: 80, margin: 24 } as const;
/* a step that is dragged goes to quarters of the places of the grid, so that steps line up by themselves */
const FINE = 4;
const fine = (value: number): number => Math.max(0, Math.round(value * FINE) / FINE);

/* how a tool draws the name of a step: as ide-links' item label, which this designer does not import, as a designer
   imports no tool; the name alone where the tool gives none */
export type NameLabel = (props: { host: ToolHost; item: Item; linkKey: string | undefined; name: string }) => VNode;

export const placeX = (step: { readonly x: number }): number => GRID.margin + step.x * GRID.columnWidth;
export const placeY = (step: { readonly y: number }): number => GRID.margin + step.y * GRID.rowHeight;
const middleY = (step: { readonly y: number }): number => placeY(step) + GRID.stepHeight / 2;
const leaves = (step: DeepReadonly<Step>): number => placeX(step) + GRID.stepWidth;

/* an arrow as it is drawn: the element it is, and its curve */
export interface DrawnArrow {
  element: string;
  d: string;
  on: boolean;
}
/* what Flow is drawn with (useFlow) */
export interface DrawnFlow {
  diagram: Diagram<FlowDocument>;
  controls: NamedControls;
  flow: DeepReadonly<FlowDocument>;
  arrows: DrawnArrow[];
  boxOf: (id: string) => PlaneBox | undefined;
  width: number;
  height: number;
  press: (at: number) => (event: PointerEvent) => void;
  /* draws an arrow from a step, by its anchor */
  lead: (at: number) => (event: PointerEvent) => void;
}

/* what Flow shows and what its events do, worked out before it is drawn */
export function useFlow(shown: Shown<FlowDocument> & DiagramShown<FlowDocument>): DrawnFlow {
  const { pick, change, locked } = shown;
  const diagram = useDiagram<FlowDocument>(shown, {
    name: 'The diagram',
    field: '.fw-edit',
    mover: (element, doc) => {
      const at = doc ? stepAt(doc, element) : undefined;
      const step = at === undefined ? undefined : doc?.nodes[at];
      if (at === undefined || !step) {
        return undefined;
      }
      return {
        by: (now, dx, dy) => {
          Object.assign(nth(now.nodes, at), {
            x: fine(step.x + dx / GRID.columnWidth),
            y: fine(step.y + dy / GRID.rowHeight),
          });
        },
      };
    },
    idOf: (doc, element) => keyOfStep(doc.nodes[stepAt(doc, element) ?? -1]),
  });
  const flow = diagram.doc ?? emptyFlow();
  const { selecting, plane } = diagram;
  const controls = namedControls(shown, diagram, {
    nameOf: (doc, element) => {
      const at = stepAt(doc, element);
      return at === undefined ? undefined : nth(doc.nodes, at).n;
    },
    setName: (doc, element, name) => {
      const at = stepAt(doc, element);
      if (at !== undefined) {
        setStep(doc, at, { name });
      }
    },
    remove: removeElements,
    linkKey: (doc, element) => {
      const at = stepAt(doc, element) ?? -1;
      return doc.nodes[at]?.id ?? `@s.${at}`;
    },
  });
  const lead =
    (at: number) =>
    (event: PointerEvent): void => {
      const room = plane.current;
      if (!room || locked || event.button) {
        return;
      }
      event.stopPropagation();
      event.preventDefault();
      const from = nth(flow.nodes, at);
      relate(event, event.currentTarget as HTMLElement, String(at), {
        targetAt: (x, y) => thingAt(room, x, y, 'data-step'),
        draw: to => {
          const end = to && onPlane(room, to);
          diagram.drawBand(end ? curve(leaves(from), middleY(from), end.x, end.y) : null);
        },
        click: () => {
          pick(stepElement(at));
        },
        done: target => {
          let made: number | undefined;
          void change(
            now => {
              made = connect(now, at, Number(target));
            },
            () => (made === undefined ? stepElement(at) : arrowElement(made)),
          );
        },
      });
    };
  return {
    diagram,
    controls,
    flow,
    arrows: flow.edges.flatMap(([from, to], at) => {
      const [start, end] = [flow.nodes[from], flow.nodes[to]];
      const element = arrowElement(at);
      return start && end
        ? [
            {
              element,
              d: curve(leaves(start), middleY(start), placeX(end) - 2, middleY(end)),
              on: selecting.on(element) && arrowAt(flow, element) !== undefined,
            },
          ]
        : [];
    }),
    boxOf: id => {
      const step = flow.nodes.find(one => keyOfStep(one) === id);
      return step && { x: placeX(step), y: placeY(step), width: GRID.stepWidth, height: GRID.stepHeight };
    },
    width: GRID.margin * 2 + GRID.stepWidth + Math.max(0, ...flow.nodes.map(step => step.x)) * GRID.columnWidth,
    height: GRID.margin * 2 + GRID.stepHeight + Math.max(0, ...flow.nodes.map(step => step.y)) * GRID.rowHeight,
    press: at => {
      const press = selecting.press(stepElement(at));
      return event => {
        if (diagram.renaming === stepElement(at)) {
          return;
        }
        if (diagram.relating && !addsToSelection(event)) {
          lead(at)(event);
        } else {
          press(event);
        }
      };
    },
    lead,
  };
}
