/* Where an element of a tool leads: the one part of the kit that reads the page, for the icon of the item it names,
   which it asks the host it is handed for. */
import type { VNode } from 'preact';
import type { ToolHost } from './contract';
import type { Item } from './types';

/* Where an element of a tool leads: a small button with the icon of the item it names, which opens that item. short
   leaves the name of the item to the title. There is none for an element that names nothing. */
export const Leads = ({
  host,
  to,
  open,
  short,
}: {
  host: ToolHost;
  to: Item | undefined;
  open: (item: Item) => void;
  short?: boolean;
}): VNode | '' =>
  to ? (
    <button
      class={'kl' + (short ? ' ic' : '')}
      data-link={to.id}
      title={`Open ${to.name}`}
      onClick={event => {
        event.stopPropagation();
        open(to);
      }}
    >
      {host.catalogue.itemIcon(to)}
      {short ? '' : <span>{to.name}</span>}
    </button>
  ) : (
    ''
  );

/* the icon of an item as it is drawn everywhere: its own or its kind's, in its colour, as the host draws it */
export const ItemIcon = ({
  host,
  item,
}: {
  host: ToolHost;
  item: Pick<Item, 'kind' | 'icon' | 'colour' | 'pseudo'>;
}): VNode => host.catalogue.itemIcon(item);
