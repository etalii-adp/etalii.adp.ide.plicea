/* What the template rich.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import { type ComponentChild, type RefObject, h, render } from 'preact';
import { type RichTogether, placeOf } from '../together/carets';
import type { MenuEntry } from '../../../dialogs/popups';
import type { Collaborator, Presence } from '../../../../contract/contract';
import { nth, nonEmpty, nonZero } from '../../../../../platform/present';
import { safeHtml } from './safe-html';
import { useRef, useLayoutEffect } from 'preact/hooks';

/* A node as a rich view shows it: an element of the tool's closed list by its tag, a text ('#text'), or a part the
   view shows and never changes ('#keep'). attrs holds the data-* the tool reads back, and alt of a picture. */
export interface ShownNode {
  tag: string;
  text?: string;
  attrs: Record<string, string>;
  children: ShownNode[];
}

export interface RichBlock {
  /* where the block's own text starts and ends in the document's text */
  readonly start: number;
  readonly end: number;
  readonly editable: boolean;
  /* what the block is, as a word the bar and the hover say: a heading, a list, a paragraph, ... */
  readonly type: string;
}

/* the formats of the bar: marks on what is selected, and the forms a block can take */
export type Mark = 'bold' | 'italic' | 'code' | 'strike' | 'link';

export type Form = 'h1' | 'h2' | 'h3' | 'p' | 'ul' | 'ol' | 'check' | 'quote' | 'pre' | 'rule';

export interface RichFormat<B extends RichBlock> {
  /* the blocks of a text; where a large text is read a part at a time, more says that what is not read yet is its
     last block, and the blocks are asked for again a moment later */
  blocks: (text: string) => B[] & { readonly more?: boolean };
  /* what a block shows */
  shown: (block: B, text: string) => ShownNode[];
  /* the document's text once a block shows `shown`; the same text where nothing of it changed */
  write: (text: string, block: B, shown: readonly ShownNode[]) => string;
  /* the document's text once a block takes another form; undefined where it cannot */
  form: (text: string, block: B, form: Form) => string | undefined;
  /* the forms the bar offers, in its order */
  readonly forms: readonly Form[];
}

export interface RichProps<B extends RichBlock> {
  text: string;
  format: RichFormat<B>;
  /* why the document cannot be changed, or nothing */
  locked: string | null;
  /* writes the document's text as one change, with its label; from is the text it was made from, so that what
     reached the document since (another's change, where it is shared) is kept beside it */
  write: (text: string, label: string, from: string) => void;
  /* Undo and Redo of the page */
  undo: (redo: boolean) => void;
  /* asks the address of a link, and calls back with it */
  askLink: (given: string, then: (address: string) => void) => void;
  /* a link was clicked with Ctrl (Cmd): its address */
  follow: (address: string, at: { x: number; y: number }) => void;
  /* a class the document's element gets, for the look of the tool */
  className?: string;
  /* a picture of the document that is a file of the project, as an address an img shows, once it is read */
  picture?: ((address: string) => Promise<string | undefined>) | undefined;
  /* merges two changes of one stretch of text made from the same text, keeping both (the host's documents.merged);
     without it, what was typed here is written as it is */
  merged?: (was: string, first: string, second: string) => string;
  /* the width the document is looked at in, as a page is; none is the width of the view */
  width?: number | null;
  /* drawn in each block after its content, as the carets of others */
  extra?: (index: number) => ComponentChild;
  /* told where the caret is: the block and the stretch of its text content that is selected */
  caret?: (at: { block: number; from: number; to: number } | null) => void;
  /* the collaboration on the document, where the page offers one (spec 107, FR-034 to FR-041) */
  together?: RichTogether;
  /* the page's context menu, at a point: it offers Collaborate where the page does */
  menu?: (items: MenuEntry[], x: number, y: number) => void;
}

/* ---- the DOM of a block as ShownNodes, and back ---------------------------------------------------------------- */

export const PICTURE = /^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/=\s]+$/i;

/* what an element of a block holds, read back */
export function shownFrom(nodes: Iterable<Node>): ShownNode[] {
  const shown: ShownNode[] = [];
  for (const node of nodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      shown.push({ tag: '#text', text: node.textContent ?? '', attrs: {}, children: [] });
      continue;
    }
    if (!(node instanceof HTMLElement)) {
      continue;
    }
    const tag = node.tagName.toLowerCase();
    if (tag === 'input') {
      continue;
    }
    const attrs: Record<string, string> = {};
    for (const attribute of Array.from(node.attributes)) {
      if (attribute.name.startsWith('data-') || (tag === 'img' && attribute.name === 'alt')) {
        attrs[attribute.name] = attribute.value;
      }
    }
    if (node.classList.contains('rich-keep')) {
      shown.push({ tag: '#keep', text: '', attrs, children: [] });
      continue;
    }
    if (node.classList.contains('rich-alt')) {
      shown.push({ tag: 'img', attrs: { ...attrs, alt: attrs.alt ?? node.textContent }, children: [] });
      continue;
    }
    if (tag === 'li') {
      const box = node.querySelector(':scope > input[type=checkbox]');
      if (box instanceof HTMLInputElement) {
        attrs['data-c'] = box.checked ? 'x' : ' ';
      }
    }
    shown.push({ tag, attrs, children: shownFrom(node.childNodes) });
  }
  /* a line break that ends an element shows nothing: it is the one a browser leaves in a block whose words were all
     taken out, and read back it would become a hard line break of its own */
  let last = shown.length - 1;
  while (last >= 0 && nth(shown, last).tag === '#text' && !nth(shown, last).text) {
    last--;
  }
  if (last >= 0 && nth(shown, last).tag === 'br' && !nth(shown, last).attrs['data-r']) {
    shown.splice(last, 1);
  }
  return shown;
}

/* ---- the caret, as a place in the text content of a block -------------------------------------------------------- */

function offsetIn(root: Node, node: Node, offset: number): number {
  const range = document.createRange();
  range.setStart(root, 0);
  range.setEnd(node, offset);
  return range.toString().length;
}

/* Where the selection is in a rich text, as offsets in its text, or nothing where it is not in it. */
export function caretIn(root: HTMLElement): { from: number; to: number } | null {
  const selection = getSelection();
  if (!selection?.rangeCount) {
    return null;
  }
  const range = selection.getRangeAt(0);
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) {
    return null;
  }
  return {
    from: offsetIn(root, range.startContainer, range.startOffset),
    to: offsetIn(root, range.endContainer, range.endOffset),
  };
}

/* Puts the selection of a rich text between two offsets of its text. */
export function putCaret(root: HTMLElement, from: number, to = from): void {
  const start = placeOf(root, from);
  const end = placeOf(root, to);
  const range = document.createRange();
  range.setStart(start.node, start.offset);
  range.setEnd(end.node, end.offset);
  const selection = getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

/* a document of more blocks than this lays out and paints only the blocks in sight (spec 107, SC-004) */
export const MANY = 400;

/* the blocks drawn at first, and how many more each moment after, of a document of more */
export const FIRST_DRAWN = 300;

export const MORE_DRAWN = 200;

/* ---- a block ------------------------------------------------------------------------------------------------------ */

export interface BlockProps {
  index: number;
  source: string;
  nodes: () => ShownNode[];
  editable: boolean;
  type: string;
  picture?: ((address: string) => Promise<string | undefined>) | undefined;
  extra?: ComponentChild | undefined;
  /* counts up where the block is to be drawn again although its source did not change; 0 where it is not */
  again?: number;
}

/* The pictures of a block that are files of the project, shown in the place of their words once they are read; one
   that is refused or not there keeps its words. An address with a scheme is never read: a picture from the network is
   not shown (FR-015). */
export function pictured(at: HTMLElement, picture: (address: string) => Promise<string | undefined>): void {
  for (const alt of Array.from(at.querySelectorAll<HTMLElement>('.rich-alt[data-h]'))) {
    const address = alt.dataset.h ?? '';
    if (!address || /^[a-z][a-z0-9+.-]*:/i.test(address) || address.startsWith('//')) {
      continue;
    }
    void picture(address).then(src => {
      if (!src || !alt.isConnected) {
        return;
      }
      const img = document.createElement('img');
      for (const attribute of Array.from(alt.attributes)) {
        if (attribute.name !== 'class') {
          img.setAttribute(attribute.name, attribute.value);
        }
      }
      if (!img.hasAttribute('alt')) {
        img.setAttribute('alt', alt.textContent);
      }
      img.contentEditable = 'false';
      img.src = src;
      alt.replaceWith(img);
    });
  }
}

/* the elements of the blocks a person is typing in, which no change of theirs draws over */
const typing = new WeakSet<HTMLElement>();
/* whether a person types in an element */
export const isTypedIn = (element: HTMLElement): boolean => typing.has(element);
/* a person types in an element */
export const typesIn = (element: HTMLElement): void => void typing.add(element);
/* nobody types in an element any more */
export const typedOut = (element: HTMLElement): boolean => typing.delete(element);

/* the text each block was drawn from: what a person typed in it is a change of that text */
const drawnOf = new WeakMap<HTMLElement, string>();
/* the text an element was drawn from */
export const drawnIn = (element: HTMLElement): string | undefined => drawnOf.get(element);
/* keeps the text an element was drawn from */
export const drawsIn = (element: HTMLElement, value: string): void => void drawnOf.set(element, value);

/* ---- the document ----------------------------------------------------------------------------------------------- */

export const QUIET = 700;

export const BAR: ReadonlyArray<{ mark?: Mark; form?: Form; label: string; keys: string; icon: string }> = [
  { mark: 'bold', label: 'Bold', keys: 'Ctrl+B', icon: 'B' },
  { mark: 'italic', label: 'Italic', keys: 'Ctrl+I', icon: 'I' },
  { mark: 'strike', label: 'Strikethrough', keys: 'Ctrl+Shift+X', icon: 'S' },
  { mark: 'code', label: 'Code', keys: 'Ctrl+E', icon: '</>' },
  { mark: 'link', label: 'Link', keys: 'Ctrl+K', icon: '🔗' },
  { form: 'h1', label: 'Heading 1', keys: 'Ctrl+Alt+1', icon: 'H1' },
  { form: 'h2', label: 'Heading 2', keys: 'Ctrl+Alt+2', icon: 'H2' },
  { form: 'h3', label: 'Heading 3', keys: 'Ctrl+Alt+3', icon: 'H3' },
  { form: 'p', label: 'Paragraph', keys: 'Ctrl+Alt+0', icon: '¶' },
  { form: 'ul', label: 'Bulleted list', keys: 'Ctrl+Shift+8', icon: '•' },
  { form: 'ol', label: 'Numbered list', keys: 'Ctrl+Shift+7', icon: '1.' },
  { form: 'check', label: 'Check list', keys: 'Ctrl+Shift+9', icon: '☑' },
  { form: 'quote', label: 'Quote', keys: 'Ctrl+Shift+.', icon: '❝' },
  { form: 'pre', label: 'Code block', keys: 'Ctrl+Alt+C', icon: '{ }' },
  { form: 'rule', label: 'Rule', keys: 'Ctrl+Alt+-', icon: '—' },
];

/* the button of the bar a key stands for */
export function barKey(event: KeyboardEvent): (typeof BAR)[number] | undefined {
  if (!(event.ctrlKey || event.metaKey)) {
    return undefined;
  }
  const key = event.key.toLowerCase();
  const code = event.code;
  const named = (event.shiftKey ? 'Shift+' : '') + (event.altKey ? 'Alt+' : '');
  return BAR.find(button => {
    const [, ...rest] = button.keys.split('+');
    const last = nth(rest, rest.length - 1).toLowerCase();
    const wants = rest
      .slice(0, -1)
      .map(part => part + '+')
      .join('');
    if (wants !== named) {
      return false;
    }
    if (/^[0-9]$/.test(last)) {
      return code === 'Digit' + last;
    }
    if (last === '.') {
      return code === 'Period';
    }
    if (last === '-') {
      return code === 'Minus';
    }
    return key === last;
  });
}

export const MARK_COMMAND: Partial<Record<Mark, string>> = { bold: 'bold', italic: 'italic', strike: 'strikeThrough' };

/* what RichText is drawn with (useRichText) */
export interface DrawnRichText<B extends RichBlock> {
  text: string;
  format: RichFormat<B>;
  together: RichTogether | undefined;
  shared: Presence | null;
  locked: string | null;
  others: Collaborator[];
  blocks: B[] & { readonly more?: boolean };
  drawn: number;
  again: { index: number; times: number };
  root: RefObject<HTMLElement | null>;
  onInput: (event: Event) => void;
  mark: (which: Mark) => void;
  form: (which: Form) => void;
  onKeyDown: (event: KeyboardEvent) => void;
  onClick: (event: MouseEvent) => void;
  onFocusOut: (event: FocusEvent) => void;
  onContextMenu: (event: MouseEvent) => void;
  onPaste: (event: ClipboardEvent) => void;
  props: RichProps<B>;
}

/* the elements a shown node is drawn as */
function drawn(node: ShownNode): ComponentChild {
  if (node.tag === '#text') {
    return node.text ?? '';
  }
  if (node.tag === '#keep') {
    const kind = node.attrs['data-k'];
    /* a comment is kept and not shown */
    if (kind === 'comment') {
      return h('span', { class: 'rich-keep', hidden: true, contentEditable: 'false', ...node.attrs });
    }
    const block = (kind === 'html' && (node.text ?? '').includes('\n')) || kind === 'block';
    const inner = kind === 'html' || kind === 'htmlInline' || kind === 'block' ? safeHtml(node.text ?? '') : node.text;
    return h(block ? 'div' : 'span', { class: 'rich-keep', contentEditable: 'false', ...node.attrs }, inner);
  }
  if (node.tag === 'img') {
    const address = node.attrs['data-h'] ?? '';
    /* a picture in the document is shown at once; one that is a file of the project once it is read (pictured) */
    return PICTURE.test(address)
      ? h('img', { ...node.attrs, src: address, contentEditable: 'false' })
      : h('span', { class: 'rich-alt', ...node.attrs }, nonEmpty(node.attrs.alt) ?? address);
  }
  if (node.tag === 'li' && node.attrs['data-c'] !== undefined) {
    return h(
      'li',
      { ...node.attrs, class: 'rich-task' },
      h('input', { type: 'checkbox', checked: node.attrs['data-c'] === 'x', contentEditable: 'false', tabIndex: -1 }),
      ...node.children.map(child => drawn(child)),
    );
  }
  if (node.tag === 'a') {
    const { ['data-h']: address = '', ...rest } = node.attrs;
    return h('a', { ...rest, 'data-h': address, title: address }, ...node.children.map(child => drawn(child)));
  }
  return h(node.tag, node.attrs, ...node.children.map(child => drawn(child)));
}

/* what Block shows and what its events do, worked out before it is drawn */
export function useBlock({ index, source, nodes, editable, type, picture, extra, again }: BlockProps): {
  index: number;
  editable: boolean;
  type: string;
  extra: ComponentChild;
  element: RefObject<HTMLDivElement | null>;
} {
  const element = useRef<HTMLDivElement>(null);
  const drawnFrom = useRef<string | null>(null);
  const drawnAgain = useRef(0);
  useLayoutEffect(() => {
    const at = element.current;
    const asked = !!again && again !== drawnAgain.current;
    if (!at || (drawnFrom.current === source && !asked)) {
      return;
    }
    /* a block a person is typing in keeps what they typed; it is drawn anew once they leave it */
    if (isTypedIn(at) && drawnFrom.current !== null) {
      return;
    }
    const caret = at.contains(document.activeElement) || document.activeElement === at ? caretIn(at) : null;
    render(null, at);
    at.textContent = '';
    render(h('div', { class: 'rich-in' }, ...nodes().map(node => drawn(node))), at);
    if (picture) {
      pictured(at, picture);
    }
    drawnFrom.current = source;
    drawnAgain.current = nonZero(again) ?? drawnAgain.current;
    drawsIn(at, source);
    if (caret) {
      putCaret(at, caret.from, caret.to);
    }
  });
  return { index, editable, type, extra, element };
}
