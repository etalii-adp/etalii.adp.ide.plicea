/* The lines of a menu, which the menus (popups.ts) are built from and drawn with (popups.tsx). */
/* One line of a menu: its label, and optionally a shortcut, an icon, a check mark, a submenu and what choosing it
   does. disabled takes the line out of use; when it is a text, the text says why. hint is a few words at its end,
   depth how far in it is, where the lines are a tree, and id what it is known by among them. sub is a second, smaller
   line under the label, and primary marks the one line a menu is for, its icon in the accent colour. */
export interface MenuItem {
  label: string;
  sub?: string;
  primary?: boolean;
  shortcut?: string;
  hint?: string;
  depth?: number;
  id?: string;
  icon?: string;
  checked?: boolean;
  disabled?: string | boolean | null;
  submenu?: MenuEntry[];
  /* a submenu that is read once the menu shows: while it is on its way, and where it comes empty, the line does its
     action as a line without a submenu does */
  later?: () => Promise<MenuEntry[]>;
  action?: () => void;
}
/* a menu also takes a heading, a separator ('-'), and nothing at all where a line does not apply */
export type MenuEntry = MenuItem | { heading: string } | '-' | false | null | undefined;
