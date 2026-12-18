/* What popups.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */
import type { MenuItem } from './menus';
import { menuIcon, ico } from './symbols';

/* the icon before a line of a menu: its own, or the one its label calls for (menu-icons.ts); a choice has none */
export const leadOf = (item: MenuItem) => {
  const icon = item.icon ?? menuIcon(item.label, item.checked !== undefined);
  return icon ? ico(icon) : '';
};

/* a dialog with a form around its body */
/* where a resizable dialog keeps the size its person chose */
export interface KeptSize {
  get(): { width: number; height: number } | null;
  set(size: { width: number; height: number }): void;
}
