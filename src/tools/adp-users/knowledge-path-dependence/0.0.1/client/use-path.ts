/* What the page of a path dependency graph keeps and works out before it is drawn: what every diagram does (useDiagram),
   the legend, and what the values come to. */
import {
  type DeepReadonly,
  type Diagram,
  type MenuEntry,
  type Point,
  useDiagram,
} from '../../../../../core/client/portal/tool/kit';
import type { RefObject } from 'preact';
import { useRef, useState } from 'preact/hooks';
import type { PathDocument } from '../document';
import { addPath, addStep, idOfElement, moveBy, placeOf } from '../format/operations';
import { type Finding, findingsOf } from '../format/findings';
import { arrange } from '../format/places';
import { type Worked, worked } from '../format/route';
import { type Laid, laidOut } from './layout';
import type { PathShown } from './opened';

/** What is drawn of a graph at this moment. */
export interface PathDrawn {
  readonly doc: DeepReadonly<PathDocument>;
  readonly laid: Laid;
  readonly result: Worked;
}
/** How large the legend is, and whether it is open. */
export interface Legend {
  readonly open: boolean;
  readonly width: number;
  readonly height: number;
}
export interface PathState extends Diagram<PathDocument, Finding> {
  readonly legend: Legend;
  readonly setLegend: (to: Partial<Legend>) => void;
  /* the menu of the graph as a whole, at a place of the document */
  readonly everything: (place: Point) => MenuEntry[];
  /* what is drawn now, for a gesture that goes on while somebody else changes the graph */
  readonly drawnNow: RefObject<PathDrawn | null>;
}

/** The state of a graph that is open: what every diagram has, and its legend. */
export function usePathState(shown: PathShown): PathState {
  const [legend, setLegend] = useState<Legend>({ open: false, width: 300, height: 250 });
  const drawnNow = useRef<PathDrawn>(null);
  const diagram = useDiagram<PathDocument, Finding>(shown, {
    name: 'The path dependency graph',
    field: '.pdg-edit',
    mover: element =>
      placeOf(element)?.what === 'w'
        ? undefined
        : {
            by: (doc, dx, dy) => {
              moveBy(doc, element, dx, dy);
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
    legend,
    setLegend: to => {
      setLegend(was => ({ ...was, ...to }));
    },
    drawnNow,
    everything: place => [
      entry('Begin a Path Here', 'path-dependence', () => {
        diagram.run(d => addPath(d, place), true);
      }),
      entry('Add Step Here', 'plus', () => {
        diagram.run(d => addStep(d, place), true);
      }),
      '-',
      entry('Tidy Up', 'sort', () => {
        diagram.run(arrange);
      }),
      ...diagram.noteEntries(),
      ...diagram.offered(),
    ],
  };
}

/** Works out what is drawn of a graph as it is at this moment. */
export const drawnOf = (doc: DeepReadonly<PathDocument>): PathDrawn => ({
  doc,
  laid: laidOut(doc),
  result: worked(doc),
});
