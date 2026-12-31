/* What document-area.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */
import type { Item } from '../types';
import { KINDS, iconColor } from '../kinds';
import { nonEmpty, present } from '../../../../platform/present';

export const tabIcon = (item: Item): string =>
  item.pseudo
    ? item.entries
      ? 'folder'
      : (nonEmpty(item.icon) ?? 'file')
    : (nonEmpty(item.icon) ?? present(KINDS[item.kind], 'KINDS[item.kind]').icon);

export const tabColor = (item: Item): string => 'c-' + iconColor(item);
