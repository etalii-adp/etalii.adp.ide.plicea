/* What the template tabs.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import { h, type ComponentChild, type RefObject, type TargetedMouseEvent, type TargetedPointerEvent } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { KEYS as COMMANDS } from '../../../keys/default-keys';
import { pressed } from '../../../keys';
import { clamp, drop, raise } from '../../../dom';

/* the tabs of the row a tab is in: those of its own row, not of a row inside one of them */
const rowOf = (tab: HTMLElement): HTMLElement[] => {
  const list = tab.closest('[role="tablist"]');
  return list
    ? [...list.querySelectorAll<HTMLElement>('[role="tab"]')].filter(one => one.closest('[role="tablist"]') === list)
    : [tab];
};

/* where a key moves to in a row of tabs (WAI-ARIA, tabs with automatic activation): Left and Right the tab before and
   after, round, Home and End the first and the last; any other key moves nowhere */
const MOVES: Readonly<Record<string, (at: number, of: number) => number>> = {
  ArrowLeft: (at, of) => (at - 1 + of) % of,
  ArrowRight: (at, of) => (at + 1) % of,
  Home: () => 0,
  End: (_at, of) => of - 1,
};

/* the keys of a tab: one of MOVES chooses the tab it moves to and puts the focus there, and the key of Delete closes a tab that
   can be closed */
export const keyed = (event: KeyboardEvent, close: (() => void) | undefined): void => {
  const tab = event.currentTarget as HTMLElement;
  if (close && pressed(event, COMMANDS.remove)) {
    event.preventDefault();
    close();
    return;
  }
  const move = MOVES[event.key];
  if (!move || event.altKey || event.ctrlKey || event.metaKey) {
    return;
  }
  const row = rowOf(tab);
  const next = row[move(row.indexOf(tab), row.length)];
  if (!next) {
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  next.focus();
  if (next !== tab) {
    next.click();
  }
};

/* A tab of a row that is hidden, wholly or in part, as the list of the hidden tabs shows it: its name, whether it is
   the one chosen, and what choosing it in the list does. */
export interface HiddenTab {
  name: string;
  on: boolean;
  /* chooses the tab and scrolls the row to it */
  pick: () => void;
}

/* the tabs of a row that do not show whole, beyond either end of it or under its arrow */
const hiddenOf = (strip: HTMLElement, arrow: HTMLElement): HTMLElement[] => {
  const room = strip.getBoundingClientRect();
  const end = Math.min(room.right, arrow.getBoundingClientRect().left);
  return [...strip.querySelectorAll<HTMLElement>('[role="tab"]')]
    .filter(tab => tab.closest('[role="tablist"]') === strip)
    .filter(tab => {
      const at = tab.getBoundingClientRect();
      return at.left < room.left - 1 || at.right > end + 1;
    });
};
/* a tab's name as the list says it: its text, without its count and its cross */
const nameOf = (tab: HTMLElement): string => {
  const copy = tab.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('svg, .x, .tab-count').forEach(part => {
    part.remove();
  });
  return copy.textContent.trim();
};

/* the list of the hidden tabs that is open, with the arrow it is under, and what takes it away; one is open at a time */
let open: { list: HTMLElement; arrow: HTMLElement; away: () => void } | null = null;
const closeHidden = (): void => {
  if (!open) {
    return;
  }
  const { list, arrow, away } = open;
  open = null;
  away();
  arrow.classList.remove('open');
  drop(list);
};

/* What a row of tabs knows of the tabs that do not fit in it (Peter, 2026-12-19: "intellij and rider have a small arrow
   pointing downwards when there are more document tab headers than can be visualized in the space"): whether any do
   not, which is when the row shows its arrow, and what a click on the arrow does, which is to list the tabs that are
   hidden under it, each with its icon, as IntelliJ's Show Hidden Tabs does. Choosing one chooses its tab and scrolls
   the row to it; a second click on the arrow, Escape or a press anywhere else closes the list. The kit holds nothing of
   the window, so the list is the row's own rather than one of the page's popups; the template draws it and hands its
   component in. */
export const useOverflow = (
  List: (props: { tabs: readonly HiddenTab[]; close: () => void }) => ComponentChild,
): {
  strip: RefObject<HTMLDivElement | null>;
  over: boolean;
  press: (event: TargetedPointerEvent<HTMLButtonElement>) => void;
  key: (event: TargetedMouseEvent<HTMLButtonElement>) => void;
} => {
  const strip = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState(false);
  const measure = (): void => {
    const row = strip.current;
    if (row) {
      setOver(row.scrollWidth > row.clientWidth + 1);
    }
  };
  /* measured after every drawing, as a tab may have come or gone, and whenever the row changes its size */
  useLayoutEffect(measure);
  useLayoutEffect(() => {
    const row = strip.current;
    if (!row || typeof ResizeObserver === 'undefined') {
      return;
    }
    const watch = new ResizeObserver(measure);
    watch.observe(row);
    return () => {
      watch.disconnect();
      if (open && row.contains(open.arrow)) {
        closeHidden();
      }
    };
  }, []);
  const more = (arrow: HTMLButtonElement): void => {
    const row = strip.current;
    const was = open?.arrow === arrow;
    closeHidden();
    if (was || !row) {
      return;
    }
    const hidden = hiddenOf(row, arrow);
    if (!hidden.length) {
      return;
    }
    const tabs = hidden.map(tab => ({
      name: nameOf(tab),
      on: tab.getAttribute('aria-selected') === 'true',
      pick: () => {
        closeHidden();
        tab.click();
        tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      },
    }));
    const list = raise(h(List, { tabs, close: closeHidden }));
    /* each line has the icon of its tab, as the tab draws it */
    list.querySelectorAll('.lead').forEach((lead, at) => {
      const icon = hidden[at]?.querySelector(':scope > svg');
      if (icon) {
        lead.append(icon.cloneNode(true));
      }
    });
    /* under the arrow, its right edge on the arrow's, inside the window */
    const under = arrow.getBoundingClientRect();
    const size = list.getBoundingClientRect();
    list.style.left = clamp(under.right - size.width, 6, innerWidth - size.width - 6) + 'px';
    list.style.top = clamp(under.bottom + 3, 6, innerHeight - size.height - 6) + 'px';
    const outside = (press: PointerEvent): void => {
      const at = press.target as Node;
      if (!list.contains(at) && !arrow.contains(at)) {
        closeHidden();
      }
    };
    document.addEventListener('pointerdown', outside, true);
    open = {
      list,
      arrow,
      away: () => {
        document.removeEventListener('pointerdown', outside, true);
      },
    };
    arrow.classList.add('open');
    list.querySelector<HTMLElement>('.mi.on, .mi')?.focus();
  };
  /* The list opens as the arrow is pressed, as IntelliJ's does, rather than on the click: a press in a group of the
     document area that is not the active one makes it the active one first (splits.ts), which places the groups again,
     and the click that would follow that press does not reach the arrow. Pressing it takes no focus from the list. */
  const press = (event: TargetedPointerEvent<HTMLButtonElement>): void => {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    more(event.currentTarget);
  };
  /* Enter or Space on the arrow, which gives a click of no press */
  const key = (event: TargetedMouseEvent<HTMLButtonElement>): void => {
    event.stopPropagation();
    if (event.detail === 0) {
      more(event.currentTarget);
    }
  };
  return { strip, over, press, key };
};

/* the keys of the list of the hidden tabs: Up and Down move along its lines, round, Home and End to the first and the
   last, Escape closes it and gives the focus back to the row's arrow; Enter and Space choose the line, as a button */
const LINES: Readonly<Record<string, (at: number, of: number) => number>> = {
  ArrowUp: (at, of) => (at - 1 + of) % of,
  ArrowDown: (at, of) => (at + 1) % of,
  Home: () => 0,
  End: (_at, of) => of - 1,
};
export const listKeyed = (event: KeyboardEvent, close: () => void): void => {
  const list = event.currentTarget as HTMLElement;
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    const arrow = open?.arrow;
    close();
    arrow?.focus();
    return;
  }
  const move = LINES[event.key];
  if (!move) {
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  const lines = [...list.querySelectorAll<HTMLElement>('.mi')];
  const at = lines.indexOf(document.activeElement as HTMLElement);
  lines[move(Math.max(at, 0), lines.length)]?.focus();
};
