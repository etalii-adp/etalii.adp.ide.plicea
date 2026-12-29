/* What switcher.tsx and the module that draws it both use, without markup. */
import type { Item } from '../../types';

/* a line of the Switcher: an open document, and which group of tabs has it where there are several */
export interface SwitcherLine {
  readonly group: string;
  readonly id: string;
  readonly item: Item;
  readonly where: string;
}

/* the id of a line, by which the list says which one is marked */
export const lineId = (at: number): string => `switcher-${at}`;
