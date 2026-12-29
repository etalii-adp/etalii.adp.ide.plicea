/* What is handed to the drawing of a structure. */
import type { StructureLanguage } from '../language';
import type {
  DeepReadonly,
  HeldSelect,
  Item,
  KeyScope,
  MenuEntry,
  Point,
  Presence,
  StickyView,
  ToolHost,
  Together,
} from '../../../../../core/client/portal/tool/kit';
import type { StructureDocument } from '../document';
import type { FoundTypes } from './types';
import type { RefObject } from 'preact';
import type { Box, Curve } from './layout';
import type { End } from '../operations';

/* what is drawn while an arrow is: its curve to the pointer, from the end that stays, and which arrow is led elsewhere */
export interface Banding {
  readonly d: string;
  readonly of?: string;
}

/* what Structure is drawn with (useStructure) */
export interface DrawnStructure {
  language: StructureLanguage;
  host: ToolHost;
  item: Item;
  doc: DeepReadonly<StructureDocument>;
  types: FoundTypes;
  locked: boolean;
  up: (() => void) | undefined;
  pick: (element: string) => void;
  plane: RefObject<HTMLDivElement | null>;
  shared: Presence | null;
  together: Together;
  looked: () => void;
  pointed: (event: PointerEvent) => void;
  away: () => void;
  unfollow: (event: PointerEvent) => void;
  held: HeldSelect;
  relating: boolean;
  band: Banding | null;
  selecting: {
    ids: readonly string[];
    on: (element: string) => boolean;
    press: (element: string) => (event: PointerEvent) => void;
    band: (elements: readonly string[], adds: boolean) => void;
    key: (event: KeyboardEvent) => boolean;
  };
  renaming: string | null;
  renamingNow: RefObject<string | null>;
  rename: (element: string | null) => void;
  labelTyped: (id: string, text: string) => void;
  keys: KeyScope;
  laid: {
    boxes: ReadonlyMap<string, Box>;
    curves: ReadonlyMap<string, Curve>;
    moved: Point;
    width: number;
    height: number;
  };
  placeOf: (x: number, y: number) => Point;
  findingOf: ReadonlyMap<string, string>;
  everything: (place: Point) => MenuEntry[];
  actions: (id: string) => MenuEntry[];
  connect: (event: PointerEvent, from: End) => void;
  pressEnd: (event: PointerEvent, id: string) => void;
  startOn: (id: string) => (event: PointerEvent) => void;
  resize: (event: PointerEvent, id: string) => void;
  open: (id: string) => void;
  notes: {
    menuOf: () => undefined;
    key: (event: KeyboardEvent) => boolean;
    commands: () => MenuEntry[];
    entries: (id: string) => MenuEntry[];
    press: (event: PointerEvent, id: string) => void;
    on: {
      edit: (id: string) => void;
      remove: (id: string) => void;
      colour: (id: string, colour: string) => void;
      tick: (id: string, box: number, checked: boolean) => void;
      input: (id: string, text: string) => void;
      key: (id: string, event: KeyboardEvent, field: HTMLTextAreaElement) => void;
      format: (
        id: string,
        what: 'bold' | 'italic' | 'underline' | 'check' | 'bullet' | 'in' | 'out',
        field: HTMLTextAreaElement,
      ) => void;
      done: (id: string) => void;
    };
    shownOf: (
      drawn: {
        note: {
          readonly id: string;
          readonly text: string;
          readonly colour: string;
          readonly author?: string;
          readonly addedAt?: string;
          readonly x: number;
          readonly y: number;
          readonly width: number;
          readonly height: number;
        };
        x: number;
        y: number;
        width: number;
        height: number;
      },
      now: Date,
    ) => StickyView;
    typeIn: (id: string, event: MouseEvent) => void;
  };
  boxOf: (id: string) => Box | undefined;
}
