/* What the template leads.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import type { ToolHost } from '../../contract/host-shell';
import type { Item } from '../../contract/types';
import type { VNode } from 'preact';

/* the icon of an item as it is drawn everywhere: its own or its kind's, in its colour, as the host draws it */
export const ItemIcon = ({
  host,
  item,
}: {
  host: ToolHost;
  item: Pick<Item, 'kind' | 'icon' | 'colour' | 'pseudo'>;
}): VNode => host.symbols.itemIcon(item);
