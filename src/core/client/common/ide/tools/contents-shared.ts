/* What contents.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */
import type { Item } from '../types';
import { KINDS } from '../kinds';

export const icon = (item: Item): string =>
  item.pseudo ? (item.entries ? 'folder' : 'file') : item.icon || KINDS[item.kind].icon;

export const git = (item: Item): string =>
  item.vcs === 'M' ? 'Modified' : item.vcs === 'A' ? 'Added' : item.ignored ? 'Ignored' : '';
