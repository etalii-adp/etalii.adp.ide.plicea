/* How a tool shows the name of an element that can be linked (Peter, 2026-12-17): the name, followed by a small link
   icon where the element is linked, that is, where another document of the project holds its id too. Pressing the icon
   goes there (HostLinks.go): the one other document opens with the element in view, or, where several hold it, a list
   of them opens under the icon to pick one from. The icon starts no drag and no selection of what it is in.

   The same icon leads elsewhere where a tool says where it leads itself (LinkIcon with go), as a relation of a table
   leads to the rows it names.

   Which elements of a document are linked is read once for the document and kept, for every label of it: it is read
   again when it is older than STALE_MS and a label is drawn, and at once when a link was made or taken away
   (LINKS_CHANGED). */
import { type VNode } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { Item, ToolHost } from '../../../../core/client/common/tool/kit';
import { ico } from '../../ide-symbols/client/public';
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
  for (const one of [...drawn]) one();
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
      if (!same(was, keys)) redraw();
    })
    .catch(() => read.set(itemId, { at: Date.now(), keys: was, reading: false }));
}

/** The keys of the elements of the document of an item that are linked, as they were read last; reading them again
    where that is long ago. */
export function linkedKeys(host: ToolHost, item: Item): ReadonlySet<string> {
  const now = read.get(item.id);
  if (!now || (!now.reading && Date.now() - now.at > STALE_MS)) refresh(host, item.id);
  return read.get(item.id)?.keys ?? NONE;
}

if (typeof document !== 'undefined')
  document.addEventListener(LINKS_CHANGED, () => {
    for (const one of read.values()) one.at = 0;
    redraw();
  });

/** The keys of the elements of the document of an item that are linked, for a view that makes room for the icon
    (LINK_ICON_WIDTH) where it places its elements; the view is drawn again when they change. */
export function useLinkedKeys(host: ToolHost, item: Item): ReadonlySet<string> {
  const [, draw] = useState(0);
  useEffect(() => {
    const again = (): void => draw(count => count + 1);
    drawn.add(again);
    return () => void drawn.delete(again);
  }, []);
  return linkedKeys(host, item);
}
/** Whether an element of the document of an item, by its key there, is linked; drawn again when that changes. */
export const useLinked = (host: ToolHost, item: Item, key: string | undefined): boolean =>
  useLinkedKeys(host, item).has(key ?? '');

/** How much wider the link icon makes a name, for a tool that sizes the element its name is in. */
export const LINK_ICON_WIDTH = 16;

/* keeps a press on the icon from reaching what it is in, where a press starts a drag, a selection or a rename */
const kept = (event: Event): void => event.stopPropagation();

/* what the icon says of itself where the element is linked */
const GOES = 'Linked: go to where else it is';
/** The small link icon: pressing it goes where go says, from the icon. */
export const LinkIcon = ({ title = GOES, go }: { title?: string; go: (from: HTMLElement) => void }): VNode => (
  <span
    class="ilk"
    role="button"
    data-link-icon=""
    title={title}
    onPointerDown={kept}
    onMouseDown={kept}
    onDblClick={kept}
    onContextMenu={kept}
    onClick={event => {
      event.stopPropagation();
      event.preventDefault();
      go(event.currentTarget as HTMLElement);
    }}
  >
    {ico('link')}
  </span>
);

/** The name of an element of the document of an item, by its key there, followed by the link icon where another
    document holds it too. text is drawn as it is given; a tool that draws the name in an element of its own passes
    that element. */
export function ItemLabel({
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
}): VNode {
  const linked = useLinked(host, item, linkKey);
  return (
    <>
      {typeof name === 'string' ? <span>{name}</span> : name}
      {linked && linkKey ? <LinkIcon go={from => host.links.go(item, linkKey, from)} /> : ''}
    </>
  );
}
