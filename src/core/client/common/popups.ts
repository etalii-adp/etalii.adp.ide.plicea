/* Menus with submenus, toasts and dialogs. */
import { h, type ComponentChild } from 'preact';
import { $$, $maybe, clamp, drop, hit, raise } from './dom';
import { Dialog, Menu, Notice, Toast } from './popups.tsx';
import type { KeptSize } from './popups-shared';

export type { MenuEntry, MenuItem } from './menus';
import type { MenuEntry, MenuItem } from './menus';

let openPopup: HTMLElement | null = null;
/* the button the open popup was opened from (popupAt) */
let openButton: HTMLElement | null = null;

/* Closes the popup that is open, and marks no button of the title bar as open. */
export function closePopup(): void {
  drop(openPopup);
  openPopup = null;
  $$('.tbtn.open').forEach(button => {
    button.classList.remove('open');
  });
  /* the button a popup was opened from, whatever kind of button it is: left marked, its next click would only close */
  openButton?.classList.remove('open');
  openButton = null;
}

/* places a popup that is on the page at a point, kept inside the window; it is the popup a click outside it closes */
export function place(popup: HTMLElement, x: number, y: number): void {
  openPopup = popup;
  const rect = popup.getBoundingClientRect();
  if (x + rect.width * 2 > innerWidth) {
    popup.classList.add('flip');
  }
  popup.style.left = clamp(x, 6, innerWidth - rect.width - 6) + 'px';
  popup.style.top = clamp(y, 6, innerHeight - rect.height - 6) + 'px';
}

/* A menu inside a menu opens beside its line. Where it would run off the bottom of the window it opens higher, and one
   that is higher than the window scrolls. */
function fit(line: Element | null): void {
  const inner = line && $maybe(':scope > .menu', line);
  if (!inner) {
    return;
  }
  /* in a popup that scrolls the menu is placed in the window, beside its line where that is now */
  if (getComputedStyle(inner).position === 'fixed') {
    const [beside, size] = [line.getBoundingClientRect(), inner.getBoundingClientRect()];
    if (!size.height) {
      return;
    }
    const left = beside.right - 2 + size.width > innerWidth ? beside.left + 2 - size.width : beside.right - 2;
    inner.style.left = clamp(left, 6, innerWidth - size.width - 6) + 'px';
    inner.style.top = clamp(beside.top - 7, 6, Math.max(innerHeight - size.height - 6, 6)) + 'px';
    return;
  }
  if (inner.dataset.fitted) {
    return;
  }
  const rect = inner.getBoundingClientRect();
  if (!rect.height) {
    return;
  }
  inner.dataset.fitted = '1';
  const room = innerHeight - 12;
  if (rect.height > room) {
    inner.style.maxHeight = room + 'px';
    inner.style.overflowY = 'auto';
  }
  const over = rect.top + Math.min(rect.height, room) - (innerHeight - 6);
  if (over > 0) {
    inner.style.top = inner.offsetTop - over + 'px';
  }
}

/* Raises a popup that is built of a menu's lines at a point: what is drawn is given what choosing a line does, which
   closes the popup first. */
export function popup(what: (choose: (item: MenuItem) => void) => ComponentChild, x: number, y: number): HTMLElement {
  closePopup();
  const raised = raise(
    what(item => {
      closePopup();
      item.action?.();
    }),
  );
  /* a menu inside it shows when the pointer is over its line, and when its line is chosen */
  raised.addEventListener('pointerover', event => {
    fit(hit(event, '.mi'));
  });
  raised.addEventListener('click', event => {
    const line = hit(event, '.mi');
    requestAnimationFrame(() => {
      fit(line);
    });
  });
  place(raised, x, y);
  return raised;
}
/* Shows a menu of these entries at a place on the page. */
export function menu(items: MenuEntry[], x: number, y: number): void {
  popup(choose => h(Menu, { items, choose }), x, y);
}

/* the popup of a button, under it; a second click on the button closes it */
export function popupAt(
  button: HTMLElement,
  what: (choose: (item: MenuItem) => void) => ComponentChild,
): HTMLElement | null {
  const was = button.classList.contains('open');
  closePopup();
  if (was) {
    return null;
  }
  const rect = button.getBoundingClientRect();
  const raised = popup(what, rect.left, rect.bottom + 3);
  button.classList.add('open');
  openButton = button;
  return raised;
}
/* the menu of a button */
export function menuAt(button: HTMLElement, items: MenuEntry[]): void {
  popupAt(button, choose => h(Menu, { items, choose }));
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;

/* a short message at the bottom of the page, with one action when act and fn are given */
export function toast(message: string, actionLabel?: string, action?: () => void): void {
  drop($maybe('.toast'));
  const element: HTMLElement = raise(
    h(Toast, {
      message,
      action: actionLabel,
      act: () => {
        drop(element);
        action?.();
      },
    }),
  );
  clearTimeout(toastTimer);
  toastTimer = setTimeout(
    () => {
      drop(element);
    },
    actionLabel ? 7000 : 3600,
  );
}

/* A notice that stays until it is closed or one of its actions is chosen, at the top right under the title bar. One
   notice of an id shows at a time: a second takes the place of the first. */
const notices = new Map<string, HTMLElement>();
/* Shows a notice with a title, a text and buttons, in the place of the one of the same id. */
export function notice(
  id: string,
  title: string,
  text: string,
  actions: ReadonlyArray<{ label: string; action: () => void }> = [],
): void {
  closeNotice(id);
  const element: HTMLElement = raise(
    h(Notice, {
      title,
      text,
      close: () => {
        closeNotice(id);
      },
      actions: actions.map(({ label, action }) => ({
        label,
        act: () => {
          closeNotice(id);
          action();
        },
      })),
    }),
  );
  element.dataset.notice = id;
  notices.set(id, element);
}
/* Takes away the notice of an id. */
export function closeNotice(id: string): void {
  drop(notices.get(id));
  notices.delete(id);
}

/* what a dialog has beside its two buttons: more ways to confirm it, under an arrow beside the button that does, each
   with why it is not offered where it is not; that there is nothing to confirm; and that it is a wide one */
export interface DialogExtras {
  more?: ReadonlyArray<{ label: string; why?: string; action: (dialogElement: HTMLElement) => void }>;
  disabled?: boolean;
  wide?: boolean;
  /* can be resized, the size it opens at as the least; the size chosen is kept under this name */
  sizeKept?: KeptSize;
}
/* a dialog with a form; accept gets the dialog when it is confirmed. other is a third button, apart from the two,
   that closes the dialog and does something else with what it held */
export function dialog(
  title: string,
  body: ComponentChild,
  okLabel: string,
  accept: (dialogElement: HTMLElement) => void,
  leaveLabel = 'Cancel',
  other?: { label: string; action: (dialogElement: HTMLElement) => void },
  extras: DialogExtras = {},
): void {
  const element: HTMLElement = raise(
    h(Dialog, {
      title,
      body,
      ok: okLabel,
      leave: leaveLabel,
      cancel: () => {
        drop(element);
      },
      confirm: () => {
        accept(element);
        drop(element);
      },
      other: other && {
        label: other.label,
        act: () => {
          drop(element);
          other.action(element);
        },
      },
      more: extras.more?.map(one => ({
        label: one.label,
        why: one.why,
        act: () => {
          drop(element);
          one.action(element);
        },
      })),
      disabled: extras.disabled,
      wide: extras.wide,
      sizeKept: extras.sizeKept,
    }),
  );
  $maybe('input', element)?.focus();
}

/* Copies a text to the clipboard, and says so in a toast. */
export function copy(text: string): void {
  const written = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      /* a page without a clipboard, or one that may not write to it, says the text all the same */
    }
    toast('Copied ' + text);
  };
  void written();
}

/* a click outside a popup closes it, and so does Escape */
export function wirePopups(): void {
  addEventListener(
    'pointerdown',
    event => {
      if (openPopup && !openPopup.contains(event.target as Node) && !hit(event, '.tbtn.open')) {
        closePopup();
      }
    },
    true,
  );
  addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      closePopup();
      drop($maybe('.veil'));
    }
  });
}
