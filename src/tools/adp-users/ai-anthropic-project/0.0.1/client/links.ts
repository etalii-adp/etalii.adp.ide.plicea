/* Where a link of a Claude conversation leads (etalii.adp spec 119, FR-025, FR-026): an https address opens outside
   Plicea, in the browser; a path of a file of the project the item is in opens that file in Plicea; and the id of a
   thread of the project chooses that thread. Anything else leads nowhere. */
import type { Item, ToolHost } from '../../../../../core/client/common/tool/kit';
import { chooseThread, type Reading } from './live';

/** What a link is, as the viewer follows it. */
export type Leads =
  | { readonly to: 'web'; readonly address: string }
  | { readonly to: 'file'; readonly path: string }
  | { readonly to: 'thread'; readonly thread: string }
  | { readonly to: 'nowhere' };

/** Where an address of a message leads, given the threads of the project. */
export function leadsOf(address: string, threads: ReadonlyArray<{ id: string }>): Leads {
  const said = address.trim();
  if (/^https?:\/\//i.test(said)) {
    return { to: 'web', address: said };
  }
  if (threads.some(one => one.id === said)) {
    return { to: 'thread', thread: said };
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(said) || !said || said.startsWith('#')) {
    return { to: 'nowhere' };
  }
  /* a path, as Claude names a file it read or wrote: relative to the project, without ./ and without a line number */
  const path = said
    .replace(/^\.\//, '')
    .replace(/:\d+(:\d+)?$/, '')
    .replace(/#.*/, '');
  return path ? { to: 'file', path } : { to: 'nowhere' };
}

/** The page of a thread at Claude, where its source names one that is https: no other address is opened. */
export const pageOf = ({ href }: { readonly href?: string | undefined }): string | undefined =>
  href && /^https:\/\//i.test(href) ? href : undefined;

/** Follows a link of the conversation an item shows: in the browser, in Plicea, or by choosing a thread. */
export function followOf(host: ToolHost, item: Item, reading: Reading): (address: string) => void {
  return address => {
    const leads = leadsOf(address, reading.threads);
    if (leads.to === 'web') {
      window.open(leads.address, '_blank', 'noopener');
    } else if (leads.to === 'thread') {
      chooseThread(host, item, reading, leads.thread);
    } else if (leads.to === 'file') {
      const found = host.hierarchy.byPath(item, leads.path) ?? host.hierarchy.byPath(item, '/' + leads.path);
      if (found) {
        host.shell.openDoc(found);
      }
    }
  };
}
