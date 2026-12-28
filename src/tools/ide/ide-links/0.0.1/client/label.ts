/* What the template label.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import type { ToolHost, Item } from '../../../../../core/client/portal/tool/kit';
import { useState, useEffect } from 'preact/hooks';
import type { VNode } from 'preact';
import { LINKS_CHANGED } from './elsewhere';

/* how long what was read of the links of a document is taken as it is */
const STALE_MS = 10_000;

const NONE: ReadonlySet<string> = new Set();

/* the keys of the elements of a document that another document holds too, by the document's item id */
interface Read {
  at: number;
  keys: ReadonlySet<string>;
  reading: boolean;
}

const read = new Map<string, Read>();
/* the labels drawn now, each told to draw again when what is linked changed */
const drawn = new Set<() => void>();

const redraw = (): void => {
  for (const one of [...drawn]) {
    one();
  }
};

/* a link that was made or taken away has every label read its document's links again; asked for as each is drawn, and
   heard once, since it is one function */
const linksChanged = (): void => {
  for (const one of read.values()) {
    one.at = 0;
  }
  redraw();
};

const same = (one: ReadonlySet<string>, other: ReadonlySet<string>): boolean =>
  one.size === other.size && [...one].every(key => other.has(key));

function refresh(host: ToolHost, itemId: string): void {
  const was = read.get(itemId)?.keys ?? NONE;
  read.set(itemId, { at: Date.now(), keys: was, reading: true });
  host.links
    .documents()
    .then(documents => {
      const document = documents.find(one => one.itemId === itemId);
      const keys = new Set((document?.items ?? []).filter(item => item.uses > 1).map(item => item.key));
      read.set(itemId, { at: Date.now(), keys, reading: false });
      if (!same(was, keys)) {
        redraw();
      }
    })
    .catch(() => read.set(itemId, { at: Date.now(), keys: was, reading: false }));
}

/** The keys of the elements of the document of an item that are linked, as they were read last; reading them again
    where that is long ago. */
export function linkedKeys(host: ToolHost, item: Item): ReadonlySet<string> {
  const now = read.get(item.id);
  if (!now || (!now.reading && Date.now() - now.at > STALE_MS)) {
    refresh(host, item.id);
  }
  return read.get(item.id)?.keys ?? NONE;
}

/** The keys of the elements of the document of an item that are linked, for a view that makes room for the icon
    (LINK_ICON_WIDTH) where it places its elements; the view is drawn again when they change. */
export function useLinkedKeys(host: ToolHost, item: Item): ReadonlySet<string> {
  const [, draw] = useState(0);
  const keys = linkedKeys(host, item);
  useEffect(() => {
    document.addEventListener(LINKS_CHANGED, linksChanged);
    const again = (): void => {
      draw(count => count + 1);
    };
    drawn.add(again);
    /* the links may have been read between the drawing and now */
    if ((read.get(item.id)?.keys ?? NONE) !== keys) {
      again();
    }
    return () => void drawn.delete(again);
  }, []);
  return keys;
}

/** Whether an element of the document of an item, by its key there, is linked; drawn again when that changes. */
export const useLinked = (host: ToolHost, item: Item, key: string | undefined): boolean =>
  useLinkedKeys(host, item).has(key ?? '');

/** How much wider the link icon makes a name, for a tool that sizes the element its name is in. */
export const LINK_ICON_WIDTH = 16;

/* keeps a press on the icon from reaching what it is in, where a press starts a drag, a selection or a rename */
export const kept = (event: Event): void => {
  event.stopPropagation();
};

/* what the icon says of itself where the element is linked */
export const GOES = 'Linked: go to where else it is';

/* what ItemLabel shows and what its events do, worked out before it is drawn */
export function useItemLabel({
  host,
  item,
  linkKey,
  name,
}: {
  host: ToolHost;
  item: Item;
  /* the key the element is linked by (HostLinks.entry): its id, or none where it has none, which is never linked */
  linkKey: string | undefined;
  name: string | VNode;
}): { linked: boolean; host: ToolHost; item: Item; linkKey: string | undefined; name: string | VNode } {
  const linked = useLinked(host, item, linkKey);
  return { linked, host, item, linkKey, name };
}
