/* The shapes of the menus, dialogs and messages of the page: the lines of a menu, and what a part of the page or a tool
   may show with them (src/core/client/portal/dialogs/popups.ts shows them, popups.tsx draws them). */
import type { ComponentChild, VNode } from 'preact';

/* One line of a menu: its label, and optionally a shortcut, an icon, a check mark, a submenu and what choosing it
   does. disabled takes the line out of use; when it is a text, the text says why. hint is a few words at its end,
   depth how far in it is, where the lines are a tree, and id what it is known by among them. sub is a second, smaller
   line under the label, and primary marks the one line a menu is for, its icon in the accent colour. */
export interface MenuItem {
  label: string;
  sub?: string | undefined;
  primary?: boolean;
  shortcut?: string | undefined;
  hint?: string | undefined;
  depth?: number;
  id?: string;
  icon?: string | undefined;
  checked?: boolean | undefined;
  disabled?: string | boolean | null | undefined;
  submenu?: MenuEntry[] | undefined;
  /* a submenu that is read once the menu shows: while it is on its way, and where it comes empty, the line does its
     action as a line without a submenu does */
  later?: () => Promise<MenuEntry[]>;
  action?: (() => void) | undefined;
}
/* a menu also takes a heading, a separator ('-'), and nothing at all where a line does not apply */
export type MenuEntry = MenuItem | { heading: string } | '-' | false | null | undefined;

/* where a resizable dialog keeps the size its person chose */
export interface KeptSize {
  get: () => { width: number; height: number } | null;
  set: (size: { width: number; height: number }) => void;
}
/* what a dialog has beside its two buttons: more ways to confirm it, under an arrow beside the button that does, each
   with why it is not offered where it is not; that there is nothing to confirm; and that it is a wide one */
export interface DialogExtras {
  more?:
    | ReadonlyArray<{ label: string; why?: string | undefined; action: (dialogElement: HTMLElement) => void }>
    | undefined;
  disabled?: boolean;
  wide?: boolean;
  /* can be resized, the size it opens at as the least; the size chosen is kept under this name */
  sizeKept?: KeptSize;
}

/* what is shown with them: a menu at a place or under a button, a popup of one's own under a button, a dialog with its
   form, a notice that stays, a short message, and a text copied with a word about it */
export interface Popups {
  menu: (items: MenuEntry[], x: number, y: number) => void;
  menuAt: (button: HTMLElement, items: MenuEntry[]) => void;
  popupAt: (button: HTMLElement, what: (choose: (item: MenuItem) => void) => ComponentChild) => HTMLElement | null;
  closePopup: () => void;
  dialog: (
    title: string,
    body: ComponentChild,
    okLabel: string,
    accept: (dialogElement: HTMLElement) => void,
    leaveLabel?: string,
    other?: { label: string; action: (dialogElement: HTMLElement) => void },
    extras?: DialogExtras,
  ) => void;
  notice: (
    id: string,
    title: string,
    text: string,
    actions?: ReadonlyArray<{ label: string; action: () => void }>,
  ) => void;
  closeNotice: (id: string) => void;
  toast: (message: string, actionLabel?: string, action?: () => void) => void;
  copy: (text: string) => void;
  MenuLine: (props: { item: MenuItem; open: boolean; toggle: () => void; choose: (item: MenuItem) => void }) => VNode;
}
