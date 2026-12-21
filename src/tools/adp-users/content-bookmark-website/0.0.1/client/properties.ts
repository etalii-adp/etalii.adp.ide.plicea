/* What the Properties show of a website bookmark beside what they show of every item: the one property it has, the URL
   of the website it shows, written into its file as one command that Undo takes back, and Open in Browser. An address
   typed without https:// is taken as one of https. What is wrong with an address the service finds in the file, and
   the Problems list it (service/checks/checks.ts). */
import type { Item, PropGroup, PropRow, ToolHost } from '../../../../../core/client/common/tool/kit';
import { urlOf, urlFault, withUrl } from '../document';
import { openInBrowser } from './links';

/* the text of an item's file as the page has it, or undefined while it is read */
const textOf = (host: ToolHost, item: Item): string | undefined => {
  const doc = host.hierarchy.doc<unknown>(item);
  return typeof doc === 'string' ? doc : undefined;
};

/** An address as it is typed, as the bookmark keeps it: a website named without a scheme is one of https. */
export const typedUrl = (typed: string): string => {
  const url = typed.trim();
  return url && !/^[a-z][a-z0-9+.-]*:/i.test(url) && /^[^\s/]+\.[^\s/]+/.test(url) ? `https://${url}` : url;
};

/** Writes another address into an item's file as one command, which Undo takes back. */
export function setUrl(host: ToolHost, item: Item, typed: string): void {
  const text = textOf(host, item);
  if (text === undefined) {
    host.problems.failed(item, 'The bookmark is not read yet. Try again in a moment.');
    return;
  }
  const url = typedUrl(typed);
  if (/[\r\n]/.test(url)) {
    host.problems.failed(item, 'A URL is one line.');
    return;
  }
  const doc = withUrl(text, url);
  if (doc === text) {
    return;
  }
  void host.shell.editSeveral(() => [{ item, doc }], url ? 'Set URL' : 'Clear URL');
}

export const properties = (item: Item, host: ToolHost): PropGroup | false => {
  const text = textOf(host, item);
  if (text === undefined) {
    return false;
  }
  const url = urlOf(text);
  const lock = !!(host.hierarchy.lockedWhy(item) ?? host.hierarchy.unwritable(item));
  const rows: PropRow[] = [
    [
      'URL',
      {
        field: url,
        set: typed => {
          setUrl(host, item, typed);
        },
        lock,
        hint: 'https://',
      },
    ],
  ];
  if (url && !urlFault(url)) {
    rows.push([
      'Website',
      {
        action: 'Open in Browser',
        icon: 'globe',
        run: () => {
          openInBrowser(url);
        },
      },
    ]);
  }
  return ['Website bookmark', rows];
};
