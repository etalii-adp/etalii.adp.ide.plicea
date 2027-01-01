/* What a path dependency graph offers in the Toolbox, and the ways it is worked in. */
import {
  type DeepReadonly,
  type Point,
  RELATION,
  type Shown,
  type Together,
  type Tool,
  type ToolboxEntry,
  type ToolboxGroup,
  selectEntry,
  togetherOf,
  toolBy,
} from '../../../../../core/client/portal/tool/kit';
import type { VNode } from 'preact';
import type { PathDocument } from '../document';
import { newEmptyFile } from '../disk/starter';
import { addAfter, addGravity, addPath, addStep, elementsOf, placeOf, removeElements } from '../format/operations';
import { STEP_BOX } from '../format/places';
import { worked } from '../format/route';
import { followElements } from './follow';
import { drawnOf } from './drawn';
import { sheetOf } from './sheets';

/* the ways to work on the graph: select and move, or draw paths */
export const WAYS: readonly ToolboxGroup[] = [
  {
    title: 'Tools',
    entries: [
      selectEntry(
        'Click a step, a door or a line to select it, Shift-click to add to the selection, drag over the empty graph to select with a frame, and drag what is selected to move it',
      ),
      {
        id: RELATION,
        label: 'Draw a path',
        icon: 'route',
        color: 'accent',
        key: 'R',
        hint: 'Drag over the empty graph to begin a path there, from a step to lead another path away from it, and from a door to draw an alternative to what is behind it; let go on a step to lead the path there',
      },
    ],
  },
];
/** The way the graph shows in as its Visualization. */
export const FLOW = 'visualization';
/** How an arrow key moves what is selected. */
export const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const OFFERS: readonly ToolboxEntry[] = [
  { id: 'path', label: 'Initial Path', icon: 'path-dependence', color: 'accent' },
  { id: 'alternative', label: 'Alternative Path', icon: 'split', color: 'purple' },
  { id: 'step', label: 'Step', icon: 'commit', color: 'blue' },
  { id: 'gravity', label: 'Gravity', icon: 'gravity', color: 'orange' },
];

/** Where the document has a point of the plane, in whole points. */
export function placeAt(doc: DeepReadonly<PathDocument>, on: Point, flowing = false): Point {
  const place = drawnOf(doc, flowing).laid.inDocument(on);
  return { x: Math.round(place.x), y: Math.round(place.y) };
}
/* the step whose middle is nearest to a place */
function nearestTo(doc: DeepReadonly<PathDocument>, place: Point): number {
  const far = doc.steps.map(step =>
    Math.hypot(step.x + STEP_BOX.width / 2 - place.x, step.y + STEP_BOX.height / 2 - place.y),
  );
  return far.indexOf(Math.min(...far));
}
/* the step something is added to: that of what is marked, a way by where it begins, and otherwise the last one of the
   main path */
function stepFor(doc: DeepReadonly<PathDocument>, picked: string): number {
  const marked = placeOf(picked);
  if (marked?.what === 's') {
    return marked.at;
  }
  const id =
    marked?.what === 'w'
      ? doc.ways[marked.at]?.from
      : marked
        ? doc.gravity[marked.at]?.step
        : [...worked(doc).mainSteps].pop();
  return doc.steps.findIndex(step => step.id === id);
}
/** Adds what the Toolbox offers: where it was dropped, and otherwise where it belongs. */
export function addOffered(
  doc: PathDocument,
  { entry, at, picked }: { entry: string; at?: Point | undefined; picked: string },
  flowing = false,
): string {
  const place = at && placeAt(doc, at, flowing);
  /* what is dropped has its middle at the pointer */
  const corner = place && { x: place.x - STEP_BOX.width / 2, y: place.y - STEP_BOX.height / 2 };
  if (entry === 'path' || (entry === 'alternative' && !doc.steps.length)) {
    return addPath(doc, corner);
  }
  if (entry === 'step') {
    return addStep(doc, corner ?? { x: 0, y: Math.max(0, ...doc.steps.map(step => step.y + STEP_BOX.height * 2)) });
  }
  if (!doc.steps.length) {
    addStep(doc, { x: 0, y: 0 });
  }
  const step = place ? nearestTo(doc, place) : stepFor(doc, picked);
  return entry === 'gravity' ? addGravity(doc, step, corner) : addAfter(doc, step, corner);
}

/** What the page of a graph is handed to show. */
export type PathShown = Shown<PathDocument> & { together?: Together | undefined };
/* the tool, drawn with the component of its template (opened.tsx), which hands it in */
export const viewWith = ({ PathGraph }: { PathGraph: (props: PathShown) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<PathDocument>({
      View: given => PathGraph({ ...given, together: togetherOf(host, given.item) }),
      empty: newEmptyFile,
      notes: true,
      notesIn: 'diagram',
      follow: followElements,
      offers: [{ title: 'Path dependency graph', entries: OFFERS }],
      ways: WAYS,
      selection: {
        all: doc => elementsOf(doc),
        remove: (doc, elements) => void removeElements(doc, elements),
      },
      add: (doc, adding) => addOffered(doc, adding, host.shell.shownAs(adding.item) === FLOW),
      sheet: (doc, element, sheets) => sheetOf(doc, element, { ...sheets, host }),
    }),
  );
