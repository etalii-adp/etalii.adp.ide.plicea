import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { UrlUse } from '../document';
import { type VNode, h } from 'preact';
import { draw, type Tool } from '../../../../../core/client/common/tool/kit';
import { type BookmarkDocument, urlOf, useOf } from '../document';
import { useState } from 'preact/hooks';

/* the tool, drawn with the components of its template (view.tsx), which hands them in */
export const viewWith =
  ({ BookmarkView }: { BookmarkView: (props: { text: string }) => VNode }): Tool =>
  (area, item, host) => {
    const doc = host.hierarchy.doc<BookmarkDocument>(item);
    if (doc === undefined) {
      host.shell.waiting(area, item);
      return;
    }
    draw(area, h(BookmarkView, { key: item.id, text: typeof doc === 'string' ? doc : '' }));
  };

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'designer'] as const;

/* whether the page runs in the desktop app, which shows websites that refuse to be framed elsewhere */
export const framesAnyWebsite = (): boolean =>
  (globalThis as { pliceaApp?: { framesAnyWebsite?: boolean } }).pliceaApp?.framesAnyWebsite === true;

/* what the row says in a browser, where a website may refuse to be shown */
export const REFUSED = 'Unable to show the web page? The website probably does not allow it';

export const SANDBOX = 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox';

/* what BookmarkView shows and what its events do, worked out before it is drawn */
export function useBookmarkView({ text }: { text: string }): {
  loads: number;
  setLoads: Dispatch<StateUpdater<number>>;
  url: string;
  use: UrlUse | undefined;
} {
  const [loads, setLoads] = useState(0);
  const url = urlOf(text);
  const use = useOf(url);
  return { loads, setLoads, url, use };
}
