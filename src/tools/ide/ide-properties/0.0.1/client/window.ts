/* The Properties tool window: a property grid for the selected item or the selected part of a tool. */
import { h } from 'preact';
import { draw, type Item, type PropSheet } from '../../../../../core/client/common/tool/kit';
import { page } from './reach';
import { Properties } from './window.tsx';

/* The Properties are drawn again for something that arrived as for anything else: the sheet of one thing keeps its
   elements while it is drawn again, so a field somebody types in keeps what they typed, and the place in it, until
   they leave it (FR-020, dom.ts draw). */

/* The sheet's elements are made new only for another thing: another selected item, or another part of a tool */
const sheets = new WeakMap<PropSheet, number>();
let sheetsMade = 0;
const sheetKey = (item: Item, sheet: PropSheet | null): string => {
  if (!sheet) {
    return item.id;
  }
  let made = sheets.get(sheet);
  if (made === undefined) {
    sheets.set(sheet, (made = ++sheetsMade));
  }
  return `${item.id} ${made}`;
};

/* Draws the sheet of the selected item, or of the part of a tool that was picked: the Properties as a part
   (etalii.adp spec 109, T046). It reads the selection, the sheet that was picked, the counter a tool raises when its
   sheet changed (host.shell.redraw) and the stores a sheet is made of. */
export function renderProps(): void {
  const reach = page();
  if (!reach) {
    return;
  }
  const shown = reach.properties.shown();
  draw(
    reach.windows.body('properties'),
    h(Properties, {
      key: sheetKey(shown.item, shown.kept),
      sheet: shown.picked || reach.properties.sheetOf(shown.item),
      item: shown.item,
      on: reach.properties.on(shown.item),
    }),
  );
}
