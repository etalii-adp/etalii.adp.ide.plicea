/* Where everything of a path dependency graph is in its Visualization: the same places as in the diagram, drawn closer
   together from left to right and further apart from top to bottom, with the main path winding through them. So what is
   moved in one of the two is moved in the other. Nothing here draws. */
import type { DeepReadonly, PlaneBox, Point } from '../../../../../../core/client/portal/tool/kit';
import type { PathDocument } from '../../document';
import { HOLD_BOX, STEP_BOX } from '../../format/places';
import { type Worked, waysOf } from '../../format/route';
import { type Laid, type WayLine, halves, middleOf } from '../layout';
import { type Label, labelsOf } from './labels';
import { type Curve, along, curveLine } from './shapes';

/** How much closer the places are from left to right, and how much further apart from top to bottom. */
export const SCALE = { x: 0.68, y: 1.25 } as const;
/* how far the main path winds up and down, the room around the graph, which its glow takes as well, and the room it
   has at least */
const WAVE = 30;
const MARGIN = { x: 120, y: 90 } as const;
const ROOM = { width: 720, height: 420 } as const;
/* the box of a step and of gravity: what a person takes hold of, with its name beside it */
const NODE = 34;
/* a line between two that are about as high runs from side to side, and every other one up or down */
const LEVEL = 60;

/** Where everything is, with the curve of every way and where each name stands. */
export interface Flow extends Laid {
  readonly curves: ReadonlyArray<Curve | null>;
  readonly labels: ReadonlyMap<string, Label>;
}

/* the curve from one place to another: the main path leaves and comes in level, a branch grows up or down out of it */
function curveOf(a: Point, b: Point, main: boolean): Curve {
  if (main || Math.abs(b.y - a.y) < LEVEL) {
    const bend = (b.x - a.x) / 2;
    return [a, { x: a.x + bend, y: a.y }, { x: b.x - bend, y: b.y }, b];
  }
  const middle = (a.y + b.y) / 2;
  return [a, { x: a.x, y: middle }, { x: b.x, y: middle }, b];
}
const lineOf = (curve: Curve): WayLine => halves(...curve);

/** Where everything of a graph is in its Visualization. */
export function flowOf(doc: DeepReadonly<PathDocument>, { mainSteps, main }: Worked): Flow {
  /* the middles, in the measure of the plane */
  const middle = ({ x, y }: Point, box: { width: number; height: number }): Point => ({
    x: (x + box.width / 2) * SCALE.x,
    y: (y + box.height / 2) * SCALE.y,
  });
  const order = [...mainSteps];
  const turn = order.length > 1 ? WAVE : 0;
  const steps = doc.steps.map(step => {
    const at = middle(step, STEP_BOX);
    const nth = order.indexOf(step.id);
    return nth < 0 ? at : { x: at.x, y: at.y + (nth % 2 ? -turn : turn) };
  });
  const holds = doc.gravity.map(one => middle(one, HOLD_BOX));
  const all = [...steps, ...holds];
  const moved = {
    x: MARGIN.x - Math.min(...all.map(one => one.x), MARGIN.x),
    y: MARGIN.y - Math.min(...all.map(one => one.y), MARGIN.y),
  };
  const boxed = ({ x, y }: Point): PlaneBox => ({
    x: x + moved.x - NODE / 2,
    y: y + moved.y - NODE / 2,
    width: NODE,
    height: NODE,
  });
  const [stepBoxes, holdBoxes] = [steps.map(boxed), holds.map(boxed)];
  const byId = new Map(doc.steps.map((step, at) => [step.id, stepBoxes[at]] as const));
  const counts = new Set(waysOf(doc).map(way => way.id));
  const curves = doc.ways.map(way => {
    const [from, to] = [byId.get(way.from), byId.get(way.to)];
    return from && to && counts.has(way.id) ? curveOf(middleOf(from), middleOf(to), main.has(way.id)) : null;
  });
  const tied = doc.gravity.map((one, at): Curve | null => {
    const [step, hold] = [byId.get(one.step), holdBoxes[at]];
    return step && hold ? curveOf(middleOf(hold), middleOf(step), false) : null;
  });
  const ways = curves.map(curve => curve && lineOf(curve));
  const nodes = [
    ...doc.steps.map((step, at) => ({ id: step.id, name: step.name, when: !!step.when, box: stepBoxes[at] })),
    ...doc.gravity.map((one, at) => ({ id: one.id, name: one.name, when: true, box: holdBoxes[at] })),
  ].flatMap(({ box, ...one }) => (box ? [{ ...one, at: middleOf(box) }] : []));
  const right = Math.max(...nodes.map(({ at }) => at.x), 0);
  const bottom = Math.max(...nodes.map(({ at }) => at.y), 0);
  return {
    steps: stepBoxes,
    holds: holdBoxes,
    ways,
    ties: tied.map(curve => curve && curveLine(curve)),
    moved,
    width: Math.max(ROOM.width, right + MARGIN.x),
    height: Math.max(ROOM.height, bottom + MARGIN.y),
    curves,
    labels: labelsOf(
      nodes,
      [...curves, ...tied].flatMap(curve => (curve ? along(curve, 24) : [])),
      ways.flatMap(way => (way ? [way.door] : [])),
    ),
    inDocument: on => ({ x: (on.x - moved.x) / SCALE.x, y: (on.y - moved.y) / SCALE.y }),
    scale: SCALE,
  };
}
