/* A link of a text document (spec 107, FR-006, FR-016): its address asked when one is made, and what Ctrl-click does
   with it: a file of the project opens, any other address is offered to be copied, and nothing is followed. The page's
   dialog, menu and items are handed in by the tool, from its host. */
import { perhaps } from '../../../../../platform/present';
import { h, type ComponentChild } from 'preact';
import type { Item } from '../../../../contract/types';

export interface LinkHost {
  dialog: (title: string, body: ComponentChild, okLabel: string, accept: (dialogElement: HTMLElement) => void) => void;
  menu: (items: Array<{ label: string; icon?: string; action?: () => void }>, x: number, y: number) => void;
  byPath: (from: Item, address: string) => Item | undefined;
  open: (item: Item) => void;
}

export const richLinks = (
  of: LinkHost,
  item: Item,
): {
  askLink: (given: string, then: (address: string) => void) => void;
  follow: (address: string, at: { x: number; y: number }) => void;
} => ({
  askLink(given: string, then: (address: string) => void): void {
    of.dialog(
      'Link',
      h('label', { class: 'field' }, 'Address', h('input', { name: 'address', value: given, autofocus: true })),
      'Link',
      dialog => {
        const address = (dialog.querySelector<HTMLInputElement>('input[name=address]')?.value ?? '').trim();
        if (address) {
          then(address);
        }
      },
    );
  },
  follow(address: string, at: { x: number; y: number }): void {
    const found = of.byPath(item, address);
    if (found) {
      of.open(found);
      return;
    }
    of.menu(
      [{ label: 'Copy Address', icon: 'copy', action: () => void perhaps(navigator.clipboard)?.writeText(address) }],
      at.x,
      at.y,
    );
  },
});
