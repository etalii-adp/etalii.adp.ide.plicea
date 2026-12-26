/* Which pages of a score are in view, and the page that is shown in the status line. */
import { CONTEXT_BUTTON, LEAST, type Look, MOST, PIXELS_PER_MM, markAs, markSounding, signAt } from '../opened';
import { selectedFroms, signOf } from '../shared';
import type { Sheet } from '../engrave/paper';
import type { RefObject } from 'preact';
import type { Engraved } from '../engrave/engrave';
import type { Engraving } from '../../../../../libraries/library-vexflow/0.0.1/client/public';
import { across, zoomOf } from './use-music-pages';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { drawPage } from './draw-page';
import { present } from '../../../../../../core/platform/present';
import { sounding as soundingNow } from '../play';
import { addsToSelection, idsOf, moveButton, pickedOf, toggled } from '../../../../../../core/client/common/tool/kit';

/* marks the notes, chords and rests that are selected, wherever they are drawn */
export const mark = (within: Element, picked: string): void => {
  markAs(within, 'me-picked', selectedFroms(picked));
};

/* what Pages is drawn with (usePages) */
export interface DrawnPages {
  sheet: Sheet;
  space: number;
  shown: number[];
  holder: RefObject<HTMLDivElement | null>;
  frame: { x: number; y: number; width: number; height: number } | null;
  hovered: (event: PointerEvent) => void;
  pressed: (event: PointerEvent) => void;
  width: number;
  height: number;
  look: Look;
}

/* what Pages shows and what its events do, worked out before it is drawn */
export function usePages({
  engraved,
  engraver,
  look,
  keep,
  room,
  picked,
  pick,
  menu,
}: {
  engraved: Engraved;
  engraver: Engraving;
  look: Look;
  keep: (look: Look) => void;
  room: { width: number; height: number };
  picked: string;
  pick: (element: string) => void;
  menu: (x: number, y: number, under: string | undefined) => void;
}): DrawnPages {
  const zoom = zoomOf(look, engraved, room);
  const { sheet } = engraved;
  /* a staff space in pixels, at this zoom */
  const space = (zoom * PIXELS_PER_MM) / sheet.perMillimetre;
  const one = Math.min(look.page, engraved.pages.length - 1);
  const shown = look.mode === 'one' ? [one] : engraved.pages.map((_, index) => index);
  const holder = useRef<HTMLDivElement>(null);
  /* which sheets are drawn, for the engraving they were drawn of: a page turned to again in a sheet of its own is
     drawn again */
  const drawn = useMemo(() => new WeakSet<Element>(), [engraved]);
  /* what is selected when a page is drawn, which may be chosen after the engraving it is drawn of, as what the first
     edit of a new score adds is */
  const pickedNow = useRef(picked);
  pickedNow.current = picked;
  useEffect(() => {
    const element = holder.current;
    if (!element) {
      return;
    }
    const observer = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting) {
            continue;
          }
          const target = entry.target as HTMLDivElement;
          const number = Number(target.dataset.page);
          if (drawn.has(target)) {
            continue;
          }
          drawn.add(target);
          drawPage(
            present(target.querySelector<HTMLDivElement>('.me-ink'), "target.querySelector<HTMLDivElement>('.me-ink')"),
            present(engraved.pages[number], 'engraved.pages[number]'),
            engraved,
            engraver,
          );
          mark(target, pickedNow.current);
          markSounding(target, soundingNow());
        }
      },
      { root: element.parentElement, rootMargin: '100% 0px' },
    );
    element.querySelectorAll('.me-sheet').forEach(page => {
      observer.observe(page);
    });
    return () => {
      observer.disconnect();
    };
  }, [engraved, look.mode, look.mode === 'one' ? look.page : -1]);
  /* the page in sight, kept as the person scrolls */
  useEffect(() => {
    const scroller = holder.current?.parentElement;
    if (!scroller || look.mode === 'one') {
      return;
    }
    const scrolled = (): void => {
      const middle = scroller.getBoundingClientRect().top + scroller.clientHeight / 3;
      let page = 0;
      for (const sheetElement of scroller.querySelectorAll<HTMLElement>('.me-sheet')) {
        if (sheetElement.getBoundingClientRect().top <= middle) {
          page = Number(sheetElement.dataset.page);
        }
      }
      if (page !== look.page) {
        keep({ ...look, page });
      }
    };
    scroller.addEventListener('scroll', scrolled, { passive: true });
    return () => {
      scroller.removeEventListener('scroll', scrolled);
    };
  }, [look]);
  /* Ctrl (or Cmd) and the wheel, and so a pinch of a touchpad, zoom; the wheel alone turns the pages */
  useEffect(() => {
    const scroller = holder.current?.parentElement;
    if (!scroller) {
      return;
    }
    const wheel = (event: WheelEvent): void => {
      if (!event.ctrlKey && !event.metaKey) {
        return;
      }
      event.preventDefault();
      const by = Math.exp(-event.deltaY / 300);
      keep({ ...look, zoom: Math.max(LEAST, Math.min(MOST, zoom * by)) });
    };
    scroller.addEventListener('wheel', wheel, { passive: false });
    return () => {
      scroller.removeEventListener('wheel', wheel);
    };
  }, [look, zoom]);
  useEffect(() => {
    if (holder.current) {
      mark(holder.current, picked);
    }
  }, [picked, engraved]);
  /* the pages move with the right button held, as every canvas does (Settings, Canvas) */
  const [frame, framed] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  /* The mouse as on every canvas: the button that moves the canvas (Settings, Canvas) moves the pages, a right click
     that did not move opens the context menu, a click selects a sign (Shift or Ctrl adds it or takes it out), and a left
     drag from beside the signs draws a frame that selects what it touches. */
  /* what a click would select shows under the pointer, looked up once a frame */
  const hovering = useRef(0);
  const hovered = (event: PointerEvent): void => {
    if (event.buttons || hovering.current) {
      return;
    }
    const { clientX, clientY } = event;
    hovering.current = requestAnimationFrame(() => {
      hovering.current = 0;
      const under = signAt(clientX, clientY);
      if (holder.current) {
        markAs(holder.current, 'me-hover', under ? [under] : []);
      }
    });
  };
  const pressed = (event: PointerEvent): void => {
    const scroller = holder.current?.parentElement;
    if (!scroller || !holder.current) {
      return;
    }
    (scroller.closest('.me') as HTMLElement | null)?.focus({ preventScroll: true });
    const under = signAt(event.clientX, event.clientY);
    const start = { x: event.clientX, y: event.clientY, left: scroller.scrollLeft, top: scroller.scrollTop };
    if (event.button === moveButton() || event.button === CONTEXT_BUTTON) {
      let moved = false;
      const moves = event.button === moveButton();
      const move = (to: PointerEvent): void => {
        moved ||= Math.abs(to.clientX - start.x) + Math.abs(to.clientY - start.y) > 3;
        if (!moves) {
          return;
        }
        scroller.scrollLeft = start.left - (to.clientX - start.x);
        scroller.scrollTop = start.top - (to.clientY - start.y);
      };
      const up = (): void => {
        removeEventListener('pointermove', move);
        removeEventListener('pointerup', up);
      };
      addEventListener('pointermove', move);
      addEventListener('pointerup', up);
      if (event.button === CONTEXT_BUTTON) {
        addEventListener(
          'contextmenu',
          menuEvent => {
            menuEvent.preventDefault();
            if (!moved) {
              menu(menuEvent.clientX, menuEvent.clientY, under);
            }
          },
          { once: true, capture: true },
        );
      }
      return;
    }
    if (event.button !== 0) {
      return;
    }
    const adds = addsToSelection(event);
    const ids = idsOf(picked);
    if (under) {
      pick(adds ? pickedOf(toggled(ids, signOf(under))) : signOf(under));
      return;
    }
    const box = holder.current.getBoundingClientRect();
    const corner = { x: event.clientX - box.left, y: event.clientY - box.top };
    let dragged = false;
    const move = (to: PointerEvent): void => {
      const x = to.clientX - box.left;
      const y = to.clientY - box.top;
      dragged ||= Math.abs(x - corner.x) + Math.abs(y - corner.y) > 3;
      if (dragged) {
        framed({
          x: Math.min(x, corner.x),
          y: Math.min(y, corner.y),
          width: Math.abs(x - corner.x),
          height: Math.abs(y - corner.y),
        });
      }
    };
    const up = (to: PointerEvent): void => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      framed(null);
      if (!dragged) {
        if (!adds) {
          pick('');
        }
        return;
      }
      const left = Math.min(to.clientX, start.x);
      const right = Math.max(to.clientX, start.x);
      const top = Math.min(to.clientY, start.y);
      const bottom = Math.max(to.clientY, start.y);
      const touched = [
        ...present(holder.current, 'holder.current').querySelectorAll('[data-from]:not([data-sign^="staff-"])'),
      ]
        .filter(sign => {
          const at = sign.getBoundingClientRect();
          return at.right >= left && at.left <= right && at.bottom >= top && at.top <= bottom;
        })
        .map(sign => signOf(present(sign.getAttribute('data-from'), "sign.getAttribute('data-from')")));
      pick(pickedOf(adds ? [...new Set([...ids, ...touched])] : [...new Set(touched)]));
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
  };
  const width = sheet.width * space;
  const height = sheet.height * space;
  return { sheet, space, shown, holder, frame, hovered, pressed, width, height, look };
}

/* what PageIndicator shows and what its events do, worked out before it is drawn; ${tag} says which of its returns it reached */
export function usePageIndicator({
  engraved,
  look,
  keep,
  room,
}: {
  engraved: Engraved | undefined;
  look: Look;
  keep: (look: Look) => void;
  room: { current: HTMLDivElement | null };
}):
  | { stop: 0; count?: undefined; page?: undefined; step?: undefined; go?: undefined }
  | { stop: 1; count: number; page: number; step: number; go: (to: number) => void } {
  if (!engraved) {
    return { stop: 0 as const };
  }
  const count = engraved.pages.length;
  const page = Math.min(look.page, count - 1);
  const step = across(look.mode);
  const go = (to: number): void => {
    const next = Math.max(0, Math.min(count - 1, to));
    keep({ ...look, page: next });
    if (look.mode !== 'one') {
      room.current?.querySelector(`[data-page="${next}"]`)?.scrollIntoView({ block: 'start' });
    }
  };
  return { stop: 1 as const, count, page, step, go };
}
