/* Keeps the browser out of the IDE's way: its keyboard shortcuts, the back and forward buttons of a mouse and its
   context menu do nothing on this page, so the IDE can give each of them a meaning of its own, on Windows and on a Mac
   alike (Peter, 2026-11-27). Only the browser's own answer is taken away: every key and button still reaches the IDE's
   handlers.

   A text field keeps what typing needs: the clipboard, select all, undo and redo, moving and deleting by word or line,
   and the characters a keyboard types with AltGr or Option. Text that is selected outside a document, such as an answer
   of the Agent, keeps Ctrl+C, and a right click on it or in a text field shows the IDE's menu for text (clipboard.ts).

   A browser keeps a few shortcuts to itself whatever a page does: a new tab or window, closing one, switching tabs,
   quitting. Chromium hands over those as well while the page is in full screen or runs as an installed app (its
   Keyboard Lock), so the IDE asks for them there; View, Enter Full Screen and F11 put the IDE in full screen. */
import { copiesSelection, textMenu } from '../tree/clipboard';
import { ignored } from '../../../../log';

const isMac = /Mac|iPhone|iPad/.test(navigator.platform);

/* inputs that take no text */
const NO_TEXT = new Set(['button', 'checkbox', 'color', 'file', 'image', 'radio', 'range', 'reset', 'submit']);
/* a field the user types text in */
const typesIn = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    target instanceof HTMLTextAreaElement ||
    (target instanceof HTMLInputElement && !NO_TEXT.has(target.type)));

/* with Ctrl, or Command on a Mac, in a text field: moving and deleting, with or without Shift */
const MOVES = new Set(['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'backspace', 'delete', 'home', 'end']);

/* true for a key press the text field under it needs for typing or editing */
function edits(event: KeyboardEvent): boolean {
  if (!typesIn(event.target)) {
    return false;
  }
  if (event.getModifierState('AltGraph')) {
    return true;
  }
  const key = event.key.toLowerCase();
  const main = event.ctrlKey || event.metaKey;
  /* Option types characters and moves by word on a Mac; on Windows Alt with an arrow is the browser's history */
  if (event.altKey) {
    return isMac && !main;
  }
  if (MOVES.has(key)) {
    return true;
  }
  if (key === 'z' || key === 'v') {
    return true;
  }
  if (event.shiftKey) {
    return false;
  }
  return key === 'a' || key === 'c' || key === 'x' || (key === 'y' && !isMac);
}

/* true for a key press the browser would answer itself: anything with Ctrl, Command or Alt, and the function keys */
const shortcut = (event: KeyboardEvent): boolean =>
  (event.ctrlKey || event.metaKey || event.altKey || /^F\d{1,2}$/.test(event.key)) &&
  !edits(event) &&
  !copiesSelection(event);

interface KeyboardLock {
  lock?: (keys?: string[]) => Promise<void>;
}
/* asks Chromium for the keys it otherwise keeps; it gives them in full screen and in an installed app, and refuses
   elsewhere */
const lockKeys = (): void => {
  (navigator as Navigator & { keyboard?: KeyboardLock }).keyboard
    ?.lock?.()
    /* not in full screen: the browser keeps its few */
    .catch(ignored('ide/browser'));
};

/* puts the IDE in full screen, or takes it out */
export function fullScreen(): void {
  if (document.fullscreenElement) {
    void document.exitFullscreen();
  } else if ('requestFullscreen' in document.documentElement) {
    document.documentElement
      .requestFullscreen()
      /* the browser refused: the IDE stays in its window */
      .catch(ignored('ide/browser'));
  }
}
export const isFullScreen = (): boolean => !!document.fullscreenElement;

/* Takes the browser's own keys that would leave or change the page, so that they are the IDE's commands instead. */
export function ownTheBrowser(): void {
  /* in the capture phase on the window, so no handler of the IDE has to remember it */
  addEventListener(
    'keydown',
    event => {
      /* the IDE's own commands, Full Screen among them, are answered where the focus is (keys.ts, listenKeys) */
      if (shortcut(event)) {
        event.preventDefault();
      }
    },
    true,
  );
  /* Alt alone moves the focus to the browser's menu when it is let go */
  addEventListener(
    'keyup',
    event => {
      if (event.key === 'Alt' || /^F\d{1,2}$/.test(event.key)) {
        event.preventDefault();
      }
    },
    true,
  );

  /* buttons 3 and 4 of a mouse are the browser's back and forward */
  const side = (event: MouseEvent): void => {
    if (event.button === 3 || event.button === 4) {
      event.preventDefault();
    }
  };
  for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'auxclick'] as const) {
    addEventListener(type, side, true);
  }

  /* Ctrl or Command with the wheel zooms the browser's page */
  addEventListener(
    'wheel',
    event => {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
      }
    },
    { capture: true, passive: false },
  );

  /* the IDE shows its own menu where it has one: for text, the one of clipboard.ts, in whose place a tool window's own
     menu shows where it has one; none elsewhere */
  addEventListener(
    'contextmenu',
    event => {
      event.preventDefault();
      textMenu(event);
    },
    true,
  );

  lockKeys();
  document.addEventListener('fullscreenchange', lockKeys);
}
