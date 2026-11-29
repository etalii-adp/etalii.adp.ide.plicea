/* Menus with submenus, toasts and dialogs. */
import { h, type ComponentChild } from 'preact';
import { $$, $maybe, clamp, drop, hit, raise } from './dom';
import { Dialog, Menu, Toast } from './popups.tsx';

/* One line of a menu: its label, and optionally a shortcut, an icon, a check mark, a submenu and what choosing it
   does. disabled takes the line out of use; when it is a text, the text says why. */
export interface MenuItem {
  label: string;
  shortcut?: string;
  icon?: string;
  checked?: boolean;
  disabled?: string | boolean | null;
  submenu?: MenuEntry[];
  action?: () => void;
}
/* a menu also takes a heading, a separator ('-'), and nothing at all where a line does not apply */
export type MenuEntry = MenuItem | { heading: string } | '-' | false | null | undefined;

let openPopup: HTMLElement | null = null;

export function closePopup(): void {
  drop(openPopup);
  openPopup = null;
  $$('.tbtn.open').forEach(button => button.classList.remove('open'));
}

/* places a popup that is on the page at a point, kept inside the window; it is the popup a click outside it closes */
export function place(popup: HTMLElement, x: number, y: number): void {
  openPopup = popup;
  const rect = popup.getBoundingClientRect();
  if (x + rect.width * 2 > innerWidth) popup.classList.add('flip');
  popup.style.left = clamp(x, 6, innerWidth - rect.width - 6) + 'px';
  popup.style.top = clamp(y, 6, innerHeight - rect.height - 6) + 'px';
}

export function menu(items: MenuEntry[], x: number, y: number): void {
  closePopup();
  place(
    raise(
      h(Menu, {
        items,
        choose: item => {
          closePopup();
          item.action?.();
        },
      }),
    ),
    x,
    y,
  );
}

/* the menu of a button, under it; a second click on the button closes it */
export function menuAt(button: HTMLElement, items: MenuEntry[]): void {
  const was = button.classList.contains('open');
  closePopup();
  if (was) return;
  const rect = button.getBoundingClientRect();
  menu(items, rect.left, rect.bottom + 3);
  button.classList.add('open');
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
  toastTimer = setTimeout(() => drop(element), actionLabel ? 7000 : 3600);
}

/* a dialog with a form; fn gets the dialog when it is confirmed */
export function dialog(
  title: string,
  body: ComponentChild,
  okLabel: string,
  accept: (dialogElement: HTMLElement) => void,
): void {
  const element: HTMLElement = raise(
    h(Dialog, {
      title,
      body,
      ok: okLabel,
      cancel: () => drop(element),
      confirm: () => {
        accept(element);
        drop(element);
      },
    }),
  );
  $maybe('input', element)?.focus();
}

export function copy(text: string): void {
  const done = () => toast('Copied ' + text);
  try {
    navigator.clipboard.writeText(text).then(done, done);
  } catch {
    done();
  }
}

/* a click outside a popup closes it, and so does Escape */
export function wirePopups(): void {
  addEventListener(
    'pointerdown',
    event => {
      if (openPopup && !openPopup.contains(event.target as Node) && !hit(event, '.tbtn.open')) closePopup();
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
