/* What the template of a causal loop diagram is given to draw. */
import type {
  Collaborator,
  DeepReadonly,
  HeldSelect,
  Item,
  KeyScope,
  MenuEntry,
  Point,
  Presence,
  ToolHost,
  Together,
} from '../../../../../core/client/portal/tool/kit';
import type { CausalLoopDocument } from '../document';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { RefObject } from 'preact';
import type { Finding } from './loops';

/* what CausalLoops is drawn with (useCausalLoops) */
export type DrawnCausalLoops =
  | {
      stop: 0;
      host: ToolHost;
      up: (() => void) | undefined;
      doc: DeepReadonly<CausalLoopDocument> | null;
      everything: (place: Point) => MenuEntry[];
    }
  | {
      stop: 1;
      host: ToolHost;
      item: Item;
      pick: (element: string) => void;
      named: (link: string | undefined) => Item | undefined;
      open: (item: Item, element?: string) => void;
      locked: boolean;
      up: (() => void) | undefined;
      together: Together | undefined;
      doc: DeepReadonly<CausalLoopDocument>;
      shared: Presence | null;
      renaming: string | null;
      rename: (element: string | null) => void;
      renamingNow: RefObject<string | null>;
      plane: RefObject<HTMLDivElement | null>;
      band: string | null;
      relating: boolean;
      pulling: number | null;
      pull: Dispatch<StateUpdater<number | null>>;
      held: HeldSelect;
      selecting: {
        ids: readonly string[];
        on: (element: string) => boolean;
        press: (element: string) => (event: PointerEvent) => void;
        band: (elements: readonly string[], adds: boolean) => void;
        key: (event: KeyboardEvent) => boolean;
      };
      looked: () => void;
      pointed: (event: PointerEvent) => void;
      away: () => void;
      unfollow: (event: PointerEvent) => void;
      everything: (place: Point) => MenuEntry[];
      boxes: Array<{ width: number; x: number; y: number; w: number; h: number }>;
      arrows: Array<{
        d: string;
        start: Point;
        end: Point;
        sign: [number, number];
        late: string;
        reach: [number, number];
        side: 1 | -1;
      } | null>;
      moved: { x: number; y: number };
      width: number;
      height: number;
      placeOf: (event: MouseEvent) => Point;
      findingOf: ReadonlyMap<string, Finding>;
      pulledArrows: number[];
      actions: (element: string) => MenuEntry[];
      typed: (element: string, text: string) => void;
      keys: KeyScope;
      relateFrom: (event: PointerEvent, anchor: number, towards: boolean, was?: number) => void;
      pressVariable: (at: number) => (event: PointerEvent) => void;
      lone: number;
      loneLink:
        | {
            readonly from: number;
            readonly to: number;
            readonly sign: '-' | '+';
            readonly delay?: boolean | undefined;
            readonly flipped?: boolean | undefined;
          }
        | undefined;
      loneDrawn: {
        d: string;
        start: Point;
        end: Point;
        sign: [number, number];
        late: string;
        reach: [number, number];
        side: 1 | -1;
      } | null;
      boxOf: (id: string) => { x: number; y: number; width: number; height: number } | undefined;
      others: readonly Collaborator[];
    };
