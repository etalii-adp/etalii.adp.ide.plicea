/* What is handed to the drawing of a cascading dependency graph. */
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
import type { CascadingDocument } from '../document';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { RefObject } from 'preact';
import type { Line, Placed } from './layout';
import type { Cascaded } from './cascade';
import type { Finding } from './operations';

/* what Cascading is drawn with (useCascading) */
export type DrawnCascading =
  | {
      stop: 0;
      host: ToolHost;
      up: (() => void) | undefined;
      everything: (place: Point) => MenuEntry[];
    }
  | {
      stop: 1;
      host: ToolHost;
      item: Item;
      pick: (element: string) => void;
      locked: boolean;
      up: (() => void) | undefined;
      together: Together | undefined;
      doc: DeepReadonly<CascadingDocument>;
      shared: Presence | null;
      renaming: string | null;
      rename: (element: string | null) => void;
      renamingNow: RefObject<string | null>;
      plane: RefObject<HTMLDivElement | null>;
      band: string | null;
      refused: string | null;
      refuse: Dispatch<StateUpdater<string | null>>;
      relating: boolean;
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
      run: (operation: (doc: CascadingDocument) => string, typing?: boolean) => void;
      everything: (place: Point) => MenuEntry[];
      boxes: Placed[];
      lines: Array<Line | null>;
      width: number;
      height: number;
      stateOf: (id: string) => Cascaded;
      placeOf: (x: number, y: number) => Point;
      findingOf: ReadonlyMap<string, Finding>;
      actions: (element: string) => MenuEntry[];
      typed: (element: string, text: string) => void;
      keys: KeyScope;
      connect: (event: PointerEvent, at: number, out: boolean) => void;
      pressElement: (at: number) => (event: PointerEvent) => void;
      boxOf: (id: string) => { x: number; y: number; width: number; height: number } | undefined;
      others: readonly Collaborator[];
    };
