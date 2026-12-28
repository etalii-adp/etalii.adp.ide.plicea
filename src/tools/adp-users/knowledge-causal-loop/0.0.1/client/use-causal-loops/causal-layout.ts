/* Where the variables, the links and the loops of a causal loop diagram stand. */
import type { CausalLoopDocument } from '../../document';
import { type DeepReadonly, type MenuEntry, type Point, onPlane } from '../../../../../../core/client/portal/tool/kit';
import { type Drawn, laidOut } from '../../format/layout';
import { setCause } from '../../format/operations';
import { type Cycle, cyclesOf } from '../../format/loops';
import type { CausalState } from './causal-state';

/** What the other parts of the page take from here. */
export interface CausalLayoutParts {
  readonly cycles: Cycle[];
  readonly causes: (at: number) => MenuEntry[];
  readonly moved: { x: number; y: number };
  readonly boxes: Array<{ width: number; x: number; y: number; w: number; h: number }>;
  readonly arrows: Array<Drawn | null>;
  readonly width: number;
  readonly height: number;
  readonly placeOf: (event: MouseEvent) => Point;
}

/* what it is handed */
interface CausalLayoutPartsGiven {
  readonly doc: DeepReadonly<CausalLoopDocument>;
}

/** Where the variables, the links and the loops of a causal loop diagram stand. */
export function makeCausalLayout(
  { doc }: CausalLayoutPartsGiven,
  { linked, plane, no, run }: CausalState,
): CausalLayoutParts {
  const { boxes, arrows, moved, width, height } = laidOut(doc, linked);
  /* where the document places a point of the page */
  const placeOf = (event: MouseEvent): Point => {
    const on = plane.current ? onPlane(plane.current, { x: event.clientX, y: event.clientY }) : { x: 0, y: 0 };
    return { x: Math.round(on.x - moved.x), y: Math.round(on.y - moved.y) };
  };
  /* what one variable does to each other one, as a submenu that sets it */
  const causes = (at: number): MenuEntry[] =>
    doc.variables.flatMap((other, to) => {
      if (to === at) {
        return [];
      }
      const sign = doc.links.find(link => link.from === at && link.to === to)?.sign ?? null;
      return [
        {
          label: other.name,
          submenu: [
            {
              label: 'Raises it (+)',
              checked: sign === '+',
              disabled: no,
              action: () => {
                run(d => {
                  setCause(d, at, to, '+');
                  return `v.${at}`;
                });
              },
            },
            {
              label: 'Lowers it (−)',
              checked: sign === '-',
              disabled: no,
              action: () => {
                run(d => {
                  setCause(d, at, to, '-');
                  return `v.${at}`;
                });
              },
            },
            {
              label: 'Nothing',
              checked: !sign,
              disabled: no,
              action: () => {
                run(d => {
                  setCause(d, at, to, null);
                  return `v.${at}`;
                });
              },
            },
          ],
        },
      ];
    });
  /* the cycles of the arrows, and those of them a loop can be said to be, as a submenu that says it */
  const cycles = cyclesOf(doc);
  return { cycles, causes, moved, boxes, arrows, width, height, placeOf };
}
