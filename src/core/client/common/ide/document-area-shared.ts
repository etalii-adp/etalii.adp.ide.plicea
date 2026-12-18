/* What document-area.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */
import type { Item } from './types';
import { KINDS, iconColour } from './kinds';

export const tabIcon = (item: Item): string =>
  item.pseudo ? (item.entries ? 'folder' : item.icon || 'file') : item.icon || KINDS[item.kind].icon;

export const tabColour = (item: Item): string => 'c-' + iconColour(item);
