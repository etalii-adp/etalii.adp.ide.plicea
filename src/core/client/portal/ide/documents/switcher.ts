/* The Switcher (Ctrl+Tab), as a JetBrains IDE has it (Peter, 2026-12-29): a popup in the middle of the window with the
   open documents of every group of tabs, the one shown last first. It opens with the document that showed before this
   one marked, so a short press goes back and forth between two. While Ctrl stays down, Tab marks the next line and
   Shift+Tab the one before; letting Ctrl go opens the marked document. This is how IntelliJ's Switcher.kt does it: the
   keys held down as it opens are remembered (SwitcherKeyReleaseListener), and the release of one of them navigates.
   Opened from the menu, or by a key pressed without Ctrl, Alt or Command, nothing is held: it stays until Enter, a
   click or Escape.

   Its keys are the command `switcher` of the Keymap. With Shift they go backwards. A browser keeps Ctrl+Tab to itself,
   except in full screen and in an installed app (app/browser.ts), so there is a second one, Alt+Q, for its window. */
import { effect } from '@preact/signals-core';
import { h, type ComponentChild } from 'preact';
import { $, $maybe, raise, redraw } from '../../dom';
import { closePopup, place } from '../../dialogs/popups';
import { pressed, withShift } from '../../keys';
import { KEYS } from '../../keys/default-keys';
import { crumbsOf } from '../model/shown-items';
import { state } from '../state';
import { close, show } from './document-area/decide';
import { byLastShown, type Place, shownFirst, startsAt, stepped } from './switcher/recent-documents';
import { activeGroupId } from './split-layout';
import { activate, groups } from './splits/move-tab';
import { Switcher } from './switcher/switcher.tsx';
import type { SwitcherLine } from './switcher/switcher-shared';

/* the documents by when they were last shown, since the window opened */
let places: readonly Place[] = [];
const showsNow = (): Place => ({ group: activeGroupId(), id: state.document.id });
/* Follows which document shows, in which group, for as long as the page is there. */
export function mountSwitcher(): void {
  effect(() => {
    /* the active group is no signal of its own: the layout is another one whenever it changes */
    void state.editors;
    places = shownFirst(places, showsNow());
  });
}

/* the keys that are held down while the Switcher is open, as a key press says them and as their release names them */
const HELD = [
  ['ctrlKey', 'Control'],
  ['altKey', 'Alt'],
  ['metaKey', 'Meta'],
] as const;

/* the Switcher that is open */
interface Open {
  popup: HTMLElement;
  lines: SwitcherLine[];
  at: number;
  /* the keys whose release opens the marked document; none where it stays open */
  held: readonly string[];
  /* what had the focus, which has it again where nothing is chosen */
  before: Element | null;
  /* takes its listeners of the window away */
  stop: () => void;
}
let open: Open | null = null;
/* the one that is open, or nothing where a press elsewhere closed it */
const opened = (): Open | null => (open?.popup.isConnected ? open : null);

/* the open documents of every group, the one shown last first */
function linesNow(): SwitcherLine[] {
  const all = groups();
  const lines = all.flatMap((group, at) =>
    group.tabs.map(item => ({
      group: group.group,
      id: item.id,
      item,
      where: all.length > 1 ? `Group ${at + 1}` : '',
    })),
  );
  return byLastShown(lines, places);
}

const drawn = (lines: readonly SwitcherLine[], at: number): ComponentChild => {
  const marked = lines[at];
  return h(Switcher, {
    lines,
    at,
    path: marked
      ? crumbsOf(marked.item)
          .map(one => one.name)
          .join(' › ')
      : '',
    keyed,
    choose: chosen,
  });
};
function mark(now: Open, at: number): void {
  now.at = at;
  redraw(now.popup, drawn(now.lines, at));
  $maybe('.mi.on', now.popup)?.scrollIntoView({ block: 'nearest' });
}

/* takes the Switcher off the page */
function shut(now: Open): void {
  now.stop();
  open = null;
  closePopup();
}
function cancelled(now: Open): void {
  shut(now);
  if (now.before instanceof HTMLElement && now.before.isConnected) {
    now.before.focus();
  }
}
/* Opens a line's document in the group that has it, which becomes the active one, and gives the document the focus:
   the text where it is typed in, a canvas, or else the document as a whole. */
function chosen(at: number): void {
  const now = opened();
  const line = now?.lines[at];
  if (!now || !line) {
    return;
  }
  shut(now);
  activate(line.group);
  show(line.item);
  const area = $('#doc');
  const typed = $maybe('textarea.typed, .cv', area);
  if (typed) {
    typed.focus();
    return;
  }
  area.tabIndex = -1;
  area.focus();
  area.addEventListener(
    'blur',
    () => {
      area.removeAttribute('tabindex');
    },
    { once: true },
  );
}
/* closes the marked document, as its tab's cross does; the Switcher stays, with the line after it marked */
function closed(now: Open): void {
  const line = now.lines[now.at];
  if (!line) {
    return;
  }
  const active = activeGroupId();
  activate(line.group);
  close(line.item);
  activate(active);
  now.lines = linesNow();
  mark(now, Math.min(now.at, Math.max(0, now.lines.length - 1)));
  $maybe('.switcher-list', now.popup)?.focus();
}

/* what a key does in the Switcher, whatever is held down with it */
const DOES: Readonly<Record<string, (now: Open, event: KeyboardEvent) => void>> = {
  Tab: (now, event) => {
    mark(now, stepped(now.at, event.shiftKey ? -1 : 1, now.lines.length));
  },
  ArrowDown: now => {
    mark(now, stepped(now.at, 1, now.lines.length));
  },
  ArrowUp: now => {
    mark(now, stepped(now.at, -1, now.lines.length));
  },
  Home: now => {
    mark(now, 0);
  },
  End: now => {
    mark(now, Math.max(0, now.lines.length - 1));
  },
  Enter: now => {
    chosen(now.at);
  },
  Escape: cancelled,
  Delete: closed,
  Backspace: closed,
};
/* The Switcher has every key while it is open: none reaches the document behind it. */
function keyed(event: KeyboardEvent): void {
  const now = opened();
  if (!now) {
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  const step = pressed(event, KEYS.switcher) ? 1 : pressed(event, withShift(KEYS.switcher)) ? -1 : 0;
  if (step) {
    mark(now, stepped(now.at, step, now.lines.length));
  } else {
    DOES[event.key]?.(now, event);
  }
}

/* Opens the Switcher, or marks the next line where it is open. event is the key press that asked for it, whose held
   keys keep it open until they are let go. */
export function openSwitcher(forward = true, event?: KeyboardEvent): void {
  const was = opened();
  if (was) {
    mark(was, stepped(was.at, forward ? 1 : -1, was.lines.length));
    return;
  }
  open?.stop();
  closePopup();
  const lines = linesNow();
  const at = startsAt(lines, showsNow(), forward);
  const before = document.activeElement;
  const popup = raise(drawn(lines, at));
  const size = popup.getBoundingClientRect();
  place(popup, (innerWidth - size.width) / 2, (innerHeight - size.height) / 2);
  const released = (up: KeyboardEvent): void => {
    const now = opened();
    if (now?.held.includes(up.key)) {
      chosen(now.at);
    }
  };
  /* the release of a key is not heard in another window, so the Switcher goes with the focus of this one */
  const left = (): void => {
    const now = opened();
    if (now) {
      cancelled(now);
    }
  };
  addEventListener('keyup', released, true);
  addEventListener('blur', left);
  open = {
    popup,
    lines,
    at,
    held: event ? HELD.filter(([flag]) => event[flag]).map(([, key]) => key) : [],
    before,
    stop: () => {
      removeEventListener('keyup', released, true);
      removeEventListener('blur', left);
    },
  };
  $('.switcher-list', popup).focus();
  $maybe('.mi.on', popup)?.scrollIntoView({ block: 'nearest' });
}
