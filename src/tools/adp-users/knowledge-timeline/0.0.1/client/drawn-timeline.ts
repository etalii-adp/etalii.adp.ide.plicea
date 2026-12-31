/* What is handed to the drawing of a timeline, and its ruler. */
import { type Laid, type Placed, type Tick, ticks } from './layout';
import type { RefObject } from 'preact';
import {
  type DeepReadonly,
  type HeldSelect,
  type Item,
  type KeyScope,
  type MenuEntry,
  type Presence,
  type ToolHost,
  placeOver,
  useZoom,
  type Together,
} from '../../../../../core/client/portal/tool/kit';
import { type Dispatch, type StateUpdater, useLayoutEffect, useRef } from 'preact/hooks';
import type { TimelineDocument, TimelineElement } from '../document';
import type { Finding } from '../format/arrange-and-check';

/* what TimeRuler shows and what its events do, worked out before it is drawn */
export function useTimeRuler({ laid }: { laid: Laid }): {
  zoom: number;
  place: RefObject<HTMLDivElement | null>;
  clip: RefObject<HTMLDivElement | null>;
  strip: RefObject<HTMLDivElement | null>;
  shown: Tick[];
  width: number;
  laid: Laid;
} {
  const zoom = useZoom();
  const place = useRef<HTMLDivElement>(null);
  const clip = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const shown = ticks(laid.timeAt(0), laid.timeAt(laid.width), laid.per * zoom);
  const width = laid.width * zoom;
  useLayoutEffect(() => {
    const kept = place.current;
    const surface = kept?.closest<HTMLElement>('.surf');
    if (!kept || !surface) {
      return undefined;
    }
    const lay = (): void => {
      const [room, ruler] = [clip.current, strip.current];
      const held = room?.parentElement;
      const at = placeOver(surface);
      if (!room || !ruler) {
        return;
      }
      /* without a layer over the document area the ruler is drawn in its place, which it takes */
      if (!held?.classList.contains('steady') || !at) {
        kept.style.display = 'none';
        return;
      }
      const [box, on] = [surface.getBoundingClientRect(), kept.getBoundingClientRect()];
      const scale = box.width / (surface.offsetWidth || 1) || 1;
      Object.assign(room.style, {
        left: `${at.left - Number.parseFloat(held.style.left || '0')}px`,
        top: `${at.top - Number.parseFloat(held.style.top || '0')}px`,
        width: `${surface.clientWidth}px`,
        height: `${surface.clientHeight}px`,
      });
      Object.assign(ruler.style, {
        left: `${(on.left - box.left) / scale}px`,
        top: `${(on.top - box.top) / scale}px`,
      });
    };
    lay();
    /* the plane is moved by its style or by scrolling the surface, and the room and the place change size */
    surface.addEventListener('scroll', lay);
    const moved = new MutationObserver(lay);
    const plane = surface.querySelector(':scope > .pl');
    if (plane) {
      moved.observe(plane, { attributes: true, attributeFilter: ['style'] });
    }
    const sized = new ResizeObserver(lay);
    sized.observe(surface);
    sized.observe(kept);
    return () => {
      surface.removeEventListener('scroll', lay);
      moved.disconnect();
      sized.disconnect();
    };
  });
  return { zoom, place, clip, strip, shown, width, laid };
}

/* what Timeline is drawn with (useTimeline) */
export type DrawnTimeline =
  | {
      stop: 0;
      laid: Laid | null;
      host: ToolHost;
      up: (() => void) | undefined;
      offered: () => MenuEntry[];
      noteEntries: () => MenuEntry[];
      arranging: () => MenuEntry;
      adds: (time: number, row: number) => MenuEntry[];
    }
  | {
      stop: 1;
      host: ToolHost;
      item: Item;
      picked: string;
      pick: (element: string) => void;
      named: (link: string | undefined) => Item | undefined;
      open: (item: Item, element?: string) => void;
      locked: boolean;
      up: (() => void) | undefined;
      choose: ((way: string) => void) | undefined;
      together: Together | undefined;
      doc: DeepReadonly<TimelineDocument>;
      again: Dispatch<StateUpdater<number>>;
      shared: Presence | null;
      renaming: string | null;
      rename: (element: string | null) => void;
      renamingNow: RefObject<string | null>;
      plane: RefObject<HTMLDivElement | null>;
      band: string | null;
      relating: boolean;
      held: HeldSelect;
      laid: Laid;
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
      no: string | null;
      run: (operation: (doc: TimelineDocument) => string, typing?: boolean) => void;
      offered: () => MenuEntry[];
      noteEntries: () => MenuEntry[];
      arranging: () => MenuEntry;
      adds: (time: number, row: number) => MenuEntry[];
      boxes: Placed[];
      connections: ReadonlyArray<{
        readonly id?: string;
        readonly from: string;
        readonly to: string;
        readonly label?: string;
      }>;
      findingOf: ReadonlyMap<string, Finding>;
      placeOf: (x: number, y: number) => { time: number; row: number };
      typed: (key: string, text: string) => void;
      relateFrom: (event: PointerEvent, at: number, backwards: boolean) => void;
      pressElement: (at: number) => (event: PointerEvent) => void;
      grip: (at: number, edge: 'end' | 'begin') => (event: PointerEvent) => void;
      dragging: boolean;
      hint: (element: DeepReadonly<TimelineElement>) => string;
      lone: number;
      boxOf: (id: string) => { x: number; y: number; width: number; height: number } | undefined;
      actions: (key: string) => MenuEntry[];
      keys: KeyScope;
    };
