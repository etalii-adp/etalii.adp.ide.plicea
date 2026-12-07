/* A link of a document: its address asked when one is made, and what Ctrl-click does with it (spec 107, FR-006,
   FR-016): a file of the project opens, any other address is offered to be copied, and nothing is followed. */
import { h } from 'preact';
import { host } from '../../../common/tool/host';
import type { Item } from '../../../common/tool/kit';

export function linkAsked(given: string, then: (address: string) => void): void {
  host.ui.dialog(
    'Link',
    h('label', { class: 'field' }, 'Address', h('input', { name: 'address', value: given, autofocus: true })),
    'Link',
    dialog => {
      const address = (dialog.querySelector<HTMLInputElement>('input[name=address]')?.value ?? '').trim();
      if (address) then(address);
    },
  );
}

export function followed(item: Item, address: string, at: { x: number; y: number }): void {
  const found = host.items.byPath(item, address);
  if (found) {
    host.open.pick(found);
    return;
  }
  host.ui.menu(
    [{ label: 'Copy address', icon: 'copy', action: () => void navigator.clipboard?.writeText(address) }],
    at.x,
    at.y,
  );
}
