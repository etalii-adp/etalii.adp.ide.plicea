/* What the template of an organization structure is given to draw. */
import type {
  Collaborator,
  DeepReadonly,
  HeldSelect,
  KeyScope,
  MenuEntry,
  Point,
  Presence,
  Shown,
} from '../../../../../core/client/common/tool/kit';
import type { OrgDocument } from '../document';
import { LINE_TYPES, LINE_TYPE_NAMES, childrenOf, linesOf, parentOf, topsOf } from './operations';
import { type Finding, addLine, whyNotLine } from './folds-lines-and-findings';
import type { Together } from './opened';
import type { Laid } from './layout';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { RefObject } from 'preact';

/* what can be done with a unit's lines, for its context menu: a line of each type to each other unit */
export function lineEntries(
  doc: DeepReadonly<OrgDocument>,
  at: number,
  no: string | null,
  run: (operation: (doc: OrgDocument) => string) => void,
): MenuEntry[] {
  const unit = doc.units[at];
  if (!unit) {
    return [];
  }
  return LINE_TYPE_NAMES.map(type => ({
    label: `Add ${LINE_TYPES[type].label} To`,
    disabled: no,
    submenu: doc.units.flatMap((other, place) =>
      place === at
        ? []
        : [
            {
              label: other.name,
              disabled: whyNotLine(doc, unit.id, other.id, type),
              action: () => {
                run(d => addLine(d, at, place, type));
              },
            },
          ],
    ),
  }));
}
/* how many lines a unit has, as its menu says what Delete takes with it */
export const linesSaid = (doc: DeepReadonly<OrgDocument>, at: number): number => linesOf(doc, at).length;

/* ---- what the chart works out and does while it shows: its template (opened.tsx) draws what this answers ---------- */

/* how far the pointer moves before a press on a unit is a drag */
export const STILL = 4;

/* the props the template is drawn with */
export type OrgShown = Shown<OrgDocument> & { together?: Together };

/* A unit that is dragged onto another: where the pointer is on the plane, and the unit it would go under there. */
export interface Dragging {
  at: number;
  point: Point;
  onto: number;
}

/* what OrgChart is drawn with (useOrgChart) */
export interface DrawnOrgChart {
  laid: Laid | null;
  shared: Presence | null;
  others: readonly Collaborator[];
  renaming: string | null;
  rename: Dispatch<StateUpdater<string | null>>;
  typedIn: (element: string, text: string) => void;
  stopTyping: () => void;
  renamingNow: RefObject<string | null>;
  plane: RefObject<HTMLDivElement | null>;
  band: string | null;
  dragging: Dragging | null;
  refused: string | null;
  clearRefused: () => void;
  relating: boolean;
  held: HeldSelect;
  selecting: {
    ids: readonly string[];
    on: (element: string) => boolean;
    press: (element: string) => (event: PointerEvent) => void;
    band: (elements: readonly string[], adds: boolean) => void;
    key: (event: KeyboardEvent) => boolean;
  };
  findingOf: Map<string, Finding>;
  keys: KeyScope;
  menu: (event: MouseEvent) => void;
  everything: () => MenuEntry[];
  pressUnit: (at: number) => (event: PointerEvent) => void;
  boxOf: (id: string) => { x: number; y: number; width: number; height: number } | undefined;
  looked: () => void;
  pointed: (event: PointerEvent) => void;
  away: () => void;
  unfollow: (event: PointerEvent) => void;
  fold: (at: number) => void;
  follow: (id: string | null) => void;
}

/* the unit an arrow key walks to from a unit: up to the unit it belongs to, down to the first under it that shows, and
   left or right to the one beside it; -1 where there is none */
export function walked(doc: DeepReadonly<OrgDocument>, at: number, key: string): number {
  const parent = parentOf(doc, at);
  if (key === 'ArrowUp') {
    return parent;
  }
  if (key === 'ArrowDown') {
    return doc.units[at]?.folded ? -1 : (childrenOf(doc, at)[0] ?? -1);
  }
  const siblings = parent < 0 ? topsOf(doc) : childrenOf(doc, parent);
  const place = siblings.indexOf(at);
  return siblings[place + (key === 'ArrowLeft' ? -1 : 1)] ?? -1;
}
