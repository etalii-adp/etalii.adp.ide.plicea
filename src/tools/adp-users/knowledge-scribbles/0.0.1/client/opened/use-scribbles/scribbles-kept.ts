import type { RefObject } from 'preact';
import type { Rubbing, Acting, Tied, Pointers } from '../../opened';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { ScribblesObject, ScribblesDocument } from '../../../document';
import type { HeldSelect, PlaneView, Presence } from '../../../../../../../core/client/portal/tool/kit';
import type { TextLook } from '../../../format/operations/shapes';
import type { Typed } from '../../objects';
/* What the page of a Scribbles canvas keeps while a person draws, for the parts that change it. */

/** What the other parts of the page take from here. */
export interface ScribblesState {
  readonly pen: RefObject<{ pointer: number; points: number[]; times: number[]; at: { x: number; y: number } } | null>;
  readonly ending: RefObject<() => void>;
  readonly rub: RefObject<Rubbing | null>;
  readonly wiping: RefObject<() => void>;
  readonly hold: Dispatch<StateUpdater<boolean>>;
  readonly waiting: readonly ScribblesObject[];
  readonly objects: ScribblesObject[];
  readonly wait: Dispatch<StateUpdater<readonly ScribblesObject[]>>;
  readonly retold: { id: string; object: ScribblesObject | null; until: ScribblesDocument['objects'] } | null;
  readonly retell: Dispatch<
    StateUpdater<{ id: string; object: ScribblesObject | null; until: ScribblesDocument['objects'] } | null>
  >;
  readonly lift: {
    ids: ReadonlySet<string>;
    anew?: ReadonlySet<string> | undefined;
    until?: ScribblesDocument['objects'];
  } | null;
  readonly lifting: Dispatch<
    StateUpdater<{
      ids: ReadonlySet<string>;
      anew?: ReadonlySet<string> | undefined;
      until?: ScribblesDocument['objects'];
    } | null>
  >;
  readonly lifted: RefObject<SVGGElement | null>;
  readonly placing: RefObject<string>;
  readonly band: RefObject<SVGRectElement | null>;
  readonly acting: RefObject<Acting | null>;
  readonly tie: Dispatch<StateUpdater<(Tied & { until?: ScribblesDocument['objects'] }) | null>>;
  readonly tied: (Tied & { until?: ScribblesDocument['objects'] }) | null;
  readonly erasing: {
    objects: ScribblesObject[];
    marks?: ReadonlySet<string> | undefined;
    until?: ScribblesDocument['objects'];
  } | null;
  readonly erase: Dispatch<
    StateUpdater<{
      objects: ScribblesObject[];
      marks?: ReadonlySet<string> | undefined;
      until?: ScribblesDocument['objects'];
    } | null>
  >;
  readonly at: RefObject<PlaneView>;
  readonly spot: RefObject<{ x: number; y: number } | null>;
  readonly ring: RefObject<SVGCircleElement | null>;
  readonly select: (ids: readonly string[]) => void;
  readonly type: Dispatch<StateUpdater<{ object: ScribblesObject; fresh?: TextLook | undefined; typed: Typed } | null>>;
  readonly typing: { object: ScribblesObject; fresh?: TextLook | undefined; typed: Typed } | null;
  readonly room: RefObject<SVGSVGElement | null>;
  readonly held: ScribblesObject[];
  readonly trailing: RefObject<{ lines: ScribblesObject[]; with: ScribblesObject[] } | null>;
  readonly trailed: Dispatch<StateUpdater<readonly ScribblesObject[] | null>>;
  readonly hover: Dispatch<StateUpdater<string | undefined>>;
  readonly gesture: RefObject<{ from: PlaneView; began: Pointers; now: Pointers } | null>;
  readonly pan: Dispatch<StateUpdater<boolean>>;
  readonly giveUp: () => void;
  readonly erases: boolean;
  readonly draws: boolean;
  readonly follow: () => void;
  readonly joins: boolean;
  readonly types: boolean;
  readonly space: boolean;
  readonly clicked: RefObject<{ pointer: number; x: number; y: number; adds: boolean } | null>;
  readonly over: string | undefined;
  readonly leave: (to: PlaneView) => void;
  readonly shift: HeldSelect;
  readonly end: () => void;
  readonly linked: ReadonlySet<string>;
  readonly together: Presence | null;
  readonly live: RefObject<SVGPathElement | null>;
  readonly panning: boolean;
  readonly trail: readonly ScribblesObject[] | null;
  readonly whole: () => PlaneView;
  readonly zoom: (factor: number, x?: number, y?: number) => void;
  readonly now: PlaneView;
}
