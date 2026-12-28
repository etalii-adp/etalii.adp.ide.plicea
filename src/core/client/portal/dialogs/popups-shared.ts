/* What popups.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */
import type { VNode, RefObject } from 'preact';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { KeptSize, MenuItem, MenuEntry } from '../../contract/popups';
import { menuIcon, ico } from '../symbols';
import { useState, useEffect, useRef } from 'preact/hooks';
import type { ComponentChild } from 'preact';

/* the icon before a line of a menu: its own, or the one its label calls for (menu-icons.ts); a choice has none */
export const leadOf = (item: MenuItem): '' | VNode => {
  const icon = item.icon ?? menuIcon(item.label, item.checked !== undefined);
  return icon ? ico(icon) : '';
};

/* a dialog with a form around its body */

/* what MenuLine shows and what its events do, worked out before it is drawn */
export function useMenuLine({
  item,
  open,
  toggle,
  choose,
}: {
  item: MenuItem;
  open: boolean;
  toggle: () => void;
  choose: (item: MenuItem) => void;
}): {
  disabled: boolean;
  why: string | null;
  submenu: MenuEntry[] | null;
  item: MenuItem;
  open: boolean;
  toggle: () => void;
  choose: (item: MenuItem) => void;
} {
  const disabled = !!item.disabled;
  const why = typeof item.disabled === 'string' ? item.disabled : null;
  /* the submenu that is read once the menu shows (MenuItem.later) */
  const [came, setCame] = useState<MenuEntry[] | null>(null);
  useEffect(() => {
    if (!item.later || disabled) {
      return;
    }
    let shown = true;
    item.later().then(
      entries => {
        if (shown && entries.some(Boolean)) {
          setCame(entries);
        }
      },
      () => undefined,
    );
    return () => {
      shown = false;
    };
  }, [item, disabled]);
  const submenu = (item.submenu ?? came) && !disabled ? (item.submenu ?? came) : null;
  return { disabled, why, submenu, item, open, toggle, choose };
}

/* what Menu shows and what its events do, worked out before it is drawn */
export function useMenu({ items, choose }: { items: readonly MenuEntry[]; choose: (item: MenuItem) => void }): {
  open: number;
  setOpen: Dispatch<StateUpdater<number>>;
  items: readonly MenuEntry[];
  choose: (item: MenuItem) => void;
} {
  const [open, setOpen] = useState(-1);
  return { open, setOpen, items, choose };
}

/* what Dialog is drawn with (useDialog) */
export interface DrawnDialog {
  open: boolean;
  setOpen: Dispatch<StateUpdater<boolean>>;
  form: RefObject<HTMLFormElement | null>;
  title: string;
  body: ComponentChild;
  ok: string;
  leave: string;
  cancel: () => void;
  confirm: () => void;
  other: { label: string; act: () => void } | undefined;
  more: ReadonlyArray<{ label: string; why?: string | undefined; act: () => void }> | undefined;
  disabled: boolean | undefined;
  wide: boolean | undefined;
  sizeKept: KeptSize | undefined;
}

/* what Dialog shows and what its events do, worked out before it is drawn */
export function useDialog({
  title,
  body,
  ok,
  leave,
  cancel,
  confirm,
  other,
  more,
  disabled,
  wide,
  sizeKept,
}: {
  title: string;
  body: ComponentChild;
  ok: string;
  /* what the button that leaves it says */
  leave: string;
  cancel: () => void;
  confirm: () => void;
  /* another way out of it, where it has one: a button apart from the two */
  other?: { label: string; act: () => void } | undefined;
  /* what is under the arrow beside the button that confirms, where it has more than one way to */
  more?: ReadonlyArray<{ label: string; why?: string | undefined; act: () => void }> | undefined;
  /* there is nothing to confirm */
  disabled?: boolean | undefined;
  /* a dialog with two parts beside each other */
  wide?: boolean | undefined;
  /* the dialog can be resized, from its size as it opens as the least, and the size chosen is kept in this browser under this name */
  sizeKept?: KeptSize | undefined;
}): DrawnDialog {
  const [open, setOpen] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const element = form.current;
    if (!sizeKept || !element) {
      return;
    }
    /* the size it opens at is the least; from then on the content fills what the person drags it to */
    const least = element.getBoundingClientRect();
    element.style.minWidth = `${least.width}px`;
    element.style.minHeight = `${least.height}px`;
    element.style.height = `${least.height}px`;
    element.classList.add('sized');
    const kept = sizeKept.get();
    if (kept) {
      element.style.width = `${Math.max(kept.width, least.width)}px`;
      element.style.height = `${Math.max(kept.height, least.height)}px`;
    }
    const watch = new ResizeObserver(() => {
      /* a dialog taken out of the page is not resized */
      if (!element.isConnected) {
        return;
      }
      const now = element.getBoundingClientRect();
      if (!now.width || !now.height) {
        return;
      }
      sizeKept.set({ width: Math.round(now.width), height: Math.round(now.height) });
    });
    /* the opening size is not a choice: observe once the first layout is done */
    const start = setTimeout(() => {
      watch.observe(element);
    }, 0);
    return () => {
      clearTimeout(start);
      watch.disconnect();
    };
  }, []);
  return { open, setOpen, form, title, body, ok, leave, cancel, confirm, other, more, disabled, wide, sizeKept };
}
