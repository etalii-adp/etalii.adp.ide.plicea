/* How a tool shows the name of an element that can be linked (Peter, 2026-12-17): the name, followed by a small link
   icon where the element is linked, that is, where another document of the project holds its id too. Pressing the icon
   goes there (HostLinks.go): the one other document opens with the element in view, or, where several hold it, a list
   of them opens under the icon to pick one from. The icon starts no drag and no selection of what it is in.

   The same icon leads elsewhere where a tool says where it leads itself (LinkIcon with go), as a relation of a table
   leads to the rows it names.

   Which elements of a document are linked is read once for the document and kept, for every label of it: it is read
   again when it is older than STALE_MS and a label is drawn, and at once when a link was made or taken away
   (LINKS_CHANGED). */
import type { VNode } from 'preact';
import { type Item, type ToolHost, pressKeys } from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../ide-symbols/0.0.1/client/public';
import { LINKS_CHANGED } from './elsewhere';
import { read, redraw, kept, GOES, useItemLabel } from './label';

if (typeof document !== 'undefined') {
  document.addEventListener(LINKS_CHANGED, () => {
    for (const one of read.values()) {
      one.at = 0;
    }
    redraw();
  });
}

/** The small link icon: pressing it goes where go says, from the icon. */
export const LinkIcon = ({ title = GOES, go }: { title?: string; go: (from: HTMLElement) => void }): VNode => (
  <span
    class="ilk"
    role="button"
    tabIndex={0}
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
    onKeyDown={pressKeys(go)}
  >
    {ico('link')}
  </span>
);

/** The name of an element of the document of an item, by its key there, followed by the link icon where another
    document holds it too. text is drawn as it is given; a tool that draws the name in an element of its own passes
    that element. */
export function ItemLabel(props: {
  host: ToolHost;
  item: Item;
  /* the key the element is linked by (HostLinks.entry): its id, or none where it has none, which is never linked */
  linkKey: string | undefined;
  name: string | VNode;
}): VNode {
  const { linked, host, item, linkKey, name } = useItemLabel(props);

  return (
    <>
      {typeof name === 'string' ? <span>{name}</span> : name}
      {linked && linkKey ? (
        <LinkIcon
          go={from => {
            host.links.go(item, linkKey, from);
          }}
        />
      ) : (
        ''
      )}
    </>
  );
}
