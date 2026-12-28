/* What the plan is drawn from: what plan.ts works out and plan.tsx draws. */
import type { PlaneView, Presence } from '../../../../../../core/client/portal/tool/kit';
import type { Vec2 } from '../../format/shapes/vectors';
import type { Drawn } from './floor';

/** A handle on what is selected: an end of a line, a corner, or the middle of a side, which makes a corner. */
export interface Handle {
  readonly at: Vec2;
  readonly index: number;
  readonly makes: boolean;
}
/** What plan.tsx is given: the view and its elements, what is being drawn, and what a gesture does. */
export interface PlanLooks {
  readonly room: (element: HTMLDivElement | null) => void;
  readonly view: PlaneView;
  readonly size: { readonly width: number; readonly height: number };
  readonly drawn: readonly Drawn[];
  readonly beneath: readonly Drawn[];
  readonly ids: ReadonlySet<string>;
  /* how far what is selected is dragged, on the plane */
  readonly dragged: Vec2 | undefined;
  readonly handles: readonly Handle[];
  readonly grid: { readonly step: number; readonly strong: number };
  readonly pressed: (event: PointerEvent) => void;
  readonly moved: (event: PointerEvent) => void;
  readonly left: () => void;
  readonly doubled: () => void;
  readonly context: (event: MouseEvent) => void;
  readonly band: { readonly from: Vec2; readonly to: Vec2 } | undefined;
  /* what is being drawn: its places so far with the pointer's, and what that measures */
  readonly drawing: {
    readonly points: readonly Vec2[];
    readonly pointer: Vec2 | undefined;
    readonly closed: boolean;
    readonly said: string;
    /* the outline of what a click would put there */
    readonly ghost: readonly Vec2[] | undefined;
    readonly thick: number;
  };
  readonly tool:
    | {
        readonly hint: string;
        readonly types: ReadonlyArray<{ readonly id: string; readonly name: string }>;
        readonly type: string;
        readonly choose: (type: string) => void;
        readonly done: (() => void) | undefined;
      }
    | undefined;
  readonly zoom: {
    readonly out: (() => void) | undefined;
    readonly into: (() => void) | undefined;
    readonly fit: () => void;
  };
  readonly others: ReadonlyArray<{
    readonly who: Presence['others'][number];
    readonly boxes: ReadonlyArray<{ x: number; y: number; width: number; height: number }>;
  }>;
  readonly empty: boolean;
}
