/* The diagram of steps and the arrows between them, as a data pipeline and a release pipeline are: a building block a
   tool shows its items in (etalii.adp spec 110, FR-024), which reaches the page through the tool contract alone. The
   tool says which types of step it has. */
import {
  followIds,
  relationWays,
  togetherOf,
  toolBy,
  type Point,
  type Tool,
} from '../../../../../core/client/portal/tool/kit';
import { emptyFlow, type FlowDocument, type StepKind } from './document';
import { addStep, elementsOf, removeElements, stepAt, stepElement } from './edits';
import { flowOf } from './flow.tsx';
import { GRID, TYPE_COLORS, type NameLabel } from './flow';
import { flowSheet } from './sheet';

const WAYS = relationWays(
  'Click a step or an arrow to select it, Shift-click to add to the selection, drag over the empty diagram to select with a frame, and drag what is selected to move it',
  'Drag from one step to another to make the first lead to the second',
);
/* the place of the grid whose step has its middle nearest to a point of the plane */
const onGrid = (at: Point): Point => ({
  x: Math.max(0, Math.round((at.x - GRID.margin - GRID.stepWidth / 2) / GRID.columnWidth)),
  y: Math.max(0, Math.round((at.y - GRID.margin - GRID.stepHeight / 2) / GRID.rowHeight)),
});

/* the diagram of steps, as a tool's view whose steps are of these types */
export const flow = ({ types, label }: { types: readonly StepKind[]; label?: NameLabel }): Tool =>
  toolBy(host => {
    const View = flowOf(label);
    return host.shell.editor<FlowDocument>({
      View: shown => View({ ...shown, together: togetherOf(host, shown.item) }),
      sheet: flowSheet(types),
      empty: emptyFlow,
      notes: true,
      follow: followIds<FlowDocument>(elementsOf),
      onto: 'the diagram',
      offers: [
        {
          title: 'Steps',
          entries: types.map(type => ({ id: type, label: type, color: TYPE_COLORS[type], square: true })),
        },
      ],
      ways: WAYS,
      /* what is dropped goes to the place of the grid under it; otherwise it goes behind the step that is marked, or
         the last one, with an arrow from that */
      add: (doc, { entry, at, picked }) =>
        stepElement(addStep(doc, entry as StepKind, at ? { at: onGrid(at) } : { after: stepAt(doc, picked) })),
      selection: { all: doc => elementsOf(doc).map(([element]) => element), remove: removeElements },
    });
  });
export type { FlowDocument, StepFlag, StepKind } from './document';
export type { NameLabel } from './flow';
