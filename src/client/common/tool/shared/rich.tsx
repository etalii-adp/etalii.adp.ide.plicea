/* What the rich views of the text documents share (etalii.adp spec 107, research R4 and R5): a document drawn as its
   blocks, in which a person types where they read, and the bar of formats above it. A tool says how its text is made
   of blocks, what each block shows, and how a block is written back (RichFormat); everything else is here, and names
   no tool.

   A block is an element of its own whose content is drawn from the block's text, and drawn again only when that text
   changes. Typing changes the element; when a change of a block ends (700 ms without a key, leaving the block, a key
   or button of the bar), what the element shows is read back as ShownNodes, the tool writes the block's new text, and
   the document is written as one change, which is one step of Undo. What the browser holds of a block a person is
   typing in is never drawn over by the change it made. */
import { Component, h, render, type ComponentChild, type VNode } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Carets, caretLine, placeOf, type RichTogether } from './carets.tsx';
import { PresenceRow } from '../presence.tsx';
import { safeHtml } from './safe-html';
import { Steady } from './shared.tsx';
import type { MenuEntry } from '../../popups';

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
  blocks(text: string): B[] & { readonly more?: boolean };
  /* what a block shows */
  shown(block: B, text: string): ShownNode[];
  /* the document's text once a block shows `shown`; the same text where nothing of it changed */
  write(text: string, block: B, shown: readonly ShownNode[]): string;
  /* the document's text once a block takes another form; undefined where it cannot */
  form(text: string, block: B, form: Form): string | undefined;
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
  write(text: string, label: string, from: string): void;
  /* Undo and Redo of the page */
  undo(redo: boolean): void;
  /* asks the address of a link, and calls back with it */
  askLink(given: string, then: (address: string) => void): void;
  /* a link was clicked with Ctrl (Cmd): its address */
  follow(address: string, at: { x: number; y: number }): void;
  /* a class the document's element gets, for the look of the tool */
  className?: string;
  /* a picture of the document that is a file of the project, as an address an img shows, once it is read */
  picture?: (address: string) => Promise<string | undefined>;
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

const PICTURE = /^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/=\s]+$/i;

/* the elements a shown node is drawn as */
function drawn(node: ShownNode): ComponentChild {
  if (node.tag === '#text') return node.text ?? '';
  if (node.tag === '#keep') {
    const kind = node.attrs['data-k'];
    /* a comment is kept and not shown */
    if (kind === 'comment')
      return h('span', { class: 'rich-keep', hidden: true, contentEditable: 'false', ...node.attrs });
    const block = (kind === 'html' && /\n/.test(node.text ?? '')) || kind === 'block';
    const inner = kind === 'html' || kind === 'htmlInline' || kind === 'block' ? safeHtml(node.text ?? '') : node.text;
    return h(block ? 'div' : 'span', { class: 'rich-keep', contentEditable: 'false', ...node.attrs }, inner);
  }
  if (node.tag === 'img') {
    const address = node.attrs['data-h'] ?? '';
    /* a picture in the document is shown at once; one that is a file of the project once it is read (pictured) */
    return PICTURE.test(address)
      ? h('img', { ...node.attrs, src: address, contentEditable: 'false' })
      : h('span', { class: 'rich-alt', ...node.attrs }, node.attrs.alt || address);
  }
  if (node.tag === 'li' && node.attrs['data-c'] !== undefined)
    return h(
      'li',
      { ...node.attrs, class: 'rich-task' },
      h('input', { type: 'checkbox', checked: node.attrs['data-c'] === 'x', contentEditable: 'false', tabIndex: -1 }),
      ...node.children.map(child => drawn(child)),
    );
  if (node.tag === 'a') {
    const { ['data-h']: address = '', ...rest } = node.attrs;
    return h('a', { ...rest, 'data-h': address, title: address }, ...node.children.map(child => drawn(child)));
  }
  return h(node.tag, node.attrs, ...node.children.map(child => drawn(child)));
}

/* what an element of a block holds, read back */
export function shownFrom(nodes: Iterable<Node>): ShownNode[] {
  const shown: ShownNode[] = [];
  for (const node of nodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      shown.push({ tag: '#text', text: node.textContent ?? '', attrs: {}, children: [] });
      continue;
    }
    if (!(node instanceof HTMLElement)) continue;
    const tag = node.tagName.toLowerCase();
    if (tag === 'input') continue;
    const attrs: Record<string, string> = {};
    for (const attribute of Array.from(node.attributes))
      if (attribute.name.startsWith('data-') || (tag === 'img' && attribute.name === 'alt'))
        attrs[attribute.name] = attribute.value;
    if (node.classList.contains('rich-keep')) {
      shown.push({ tag: '#keep', text: '', attrs, children: [] });
      continue;
    }
    if (node.classList.contains('rich-alt')) {
      shown.push({ tag: 'img', attrs: { ...attrs, alt: attrs.alt ?? node.textContent ?? '' }, children: [] });
      continue;
    }
    if (tag === 'li') {
      const box = node.querySelector(':scope > input[type=checkbox]');
      if (box instanceof HTMLInputElement) attrs['data-c'] = box.checked ? 'x' : ' ';
    }
    shown.push({ tag, attrs, children: shownFrom(node.childNodes) });
  }
  /* a line break that ends an element shows nothing: it is the one a browser leaves in a block whose words were all
     taken out, and read back it would become a hard line break of its own */
  let last = shown.length - 1;
  while (last >= 0 && shown[last].tag === '#text' && !shown[last].text) last--;
  if (last >= 0 && shown[last].tag === 'br' && !shown[last].attrs['data-r']) shown.splice(last, 1);
  return shown;
}

/* ---- the caret, as a place in the text content of a block -------------------------------------------------------- */

function offsetIn(root: Node, node: Node, offset: number): number {
  const range = document.createRange();
  range.setStart(root, 0);
  range.setEnd(node, offset);
  return range.toString().length;
}
export function caretIn(root: HTMLElement): { from: number; to: number } | null {
  const selection = getSelection();
  if (!selection?.rangeCount) return null;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return null;
  return {
    from: offsetIn(root, range.startContainer, range.startOffset),
    to: offsetIn(root, range.endContainer, range.endOffset),
  };
}
function putCaret(root: HTMLElement, from: number, to = from): void {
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
const MANY = 400;
/* the blocks drawn at first, and how many more each moment after, of a document of more */
const FIRST_DRAWN = 300;
const MORE_DRAWN = 200;

/* ---- a block ------------------------------------------------------------------------------------------------------ */

interface BlockProps {
  index: number;
  source: string;
  nodes: () => ShownNode[];
  editable: boolean;
  type: string;
  picture?: (address: string) => Promise<string | undefined>;
  extra?: ComponentChild;
}

/* The pictures of a block that are files of the project, shown in the place of their words once they are read; one
   that is refused or not there keeps its words. An address with a scheme is never read: a picture from the network is
   not shown (FR-015). */
function pictured(at: HTMLElement, picture: (address: string) => Promise<string | undefined>): void {
  for (const alt of Array.from(at.querySelectorAll<HTMLElement>('.rich-alt[data-h]'))) {
    const address = alt.dataset.h ?? '';
    if (!address || /^[a-z][a-z0-9+.-]*:/i.test(address) || address.startsWith('//')) continue;
    void picture(address).then(src => {
      if (!src || !alt.isConnected) return;
      const img = document.createElement('img');
      for (const attribute of Array.from(alt.attributes))
        if (attribute.name !== 'class') img.setAttribute(attribute.name, attribute.value);
      if (!img.hasAttribute('alt')) img.setAttribute('alt', alt.textContent ?? '');
      img.contentEditable = 'false';
      img.src = src;
      alt.replaceWith(img);
    });
  }
}

/* the elements of the blocks a person is typing in, which no change of theirs draws over */
const typing = new WeakSet<HTMLElement>();
/* the text each block was drawn from: what a person typed in it is a change of that text */
const drawnOf = new WeakMap<HTMLElement, string>();

function Block({ index, source, nodes, editable, type, picture, extra }: BlockProps): VNode {
  const element = useRef<HTMLDivElement>(null);
  const drawnFrom = useRef<string | null>(null);
  useLayoutEffect(() => {
    const at = element.current;
    if (!at || drawnFrom.current === source) return;
    /* a block a person is typing in keeps what they typed; it is drawn anew once they leave it */
    if (typing.has(at) && drawnFrom.current !== null) return;
    const caret = at.contains(document.activeElement) || document.activeElement === at ? caretIn(at) : null;
    render(null, at);
    at.textContent = '';
    render(h('div', { class: 'rich-in' }, ...nodes().map(node => drawn(node))), at);
    if (picture) pictured(at, picture);
    drawnFrom.current = source;
    drawnOf.set(at, source);
    if (caret) putCaret(at, caret.from, caret.to);
  });
  return (
    <div class="rich-block-row">
      <div
        ref={element}
        class={'rich-block' + (editable ? '' : ' rich-fixed')}
        data-b={index}
        data-type={type}
        contentEditable={editable ? 'true' : 'false'}
        spellcheck={editable}
        title={editable ? undefined : 'This part is changed in the Text view'}
      />
      {extra}
    </div>
  );
}

/* A block drawn again only where what it shows may have changed: a document of thousands of blocks is drawn a stretch
   at a time, and the blocks drawn before are not gone through again each time (SC-004). Its nodes are read only where
   its source changed, so a new function for them is no change. */
class KeptBlock extends Component<BlockProps> {
  override shouldComponentUpdate(next: BlockProps): boolean {
    const was = this.props;
    return (
      next.index !== was.index ||
      next.source !== was.source ||
      next.editable !== was.editable ||
      next.type !== was.type ||
      next.picture !== was.picture ||
      next.extra !== was.extra
    );
  }
  override render(): ComponentChild {
    return h(Block, this.props);
  }
}

/* ---- the document ----------------------------------------------------------------------------------------------- */

const QUIET = 700;
const BAR: readonly { mark?: Mark; form?: Form; label: string; keys: string; icon: string }[] = [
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
function barKey(event: KeyboardEvent): (typeof BAR)[number] | undefined {
  if (!(event.ctrlKey || event.metaKey)) return undefined;
  const key = event.key.toLowerCase();
  const code = event.code;
  const named = (event.shiftKey ? 'Shift+' : '') + (event.altKey ? 'Alt+' : '');
  return BAR.find(button => {
    const [, ...rest] = button.keys.split('+');
    const last = rest[rest.length - 1].toLowerCase();
    const wants = rest
      .slice(0, -1)
      .map(part => part + '+')
      .join('');
    if (wants !== named) return false;
    if (/^[0-9]$/.test(last)) return code === 'Digit' + last;
    if (last === '.') return code === 'Period';
    if (last === '-') return code === 'Minus';
    return key === last;
  });
}

const MARK_COMMAND: Partial<Record<Mark, string>> = { bold: 'bold', italic: 'italic', strike: 'strikeThrough' };

export function RichText<B extends RichBlock>(props: RichProps<B>): VNode {
  /* what this view wrote itself is shown at once, before the page draws it again: a paragraph split by Enter is two
     blocks for the next key, and a block a person emptied is gone */
  const [own, setOwn] = useState<{ text: string; given: string } | null>(null);
  const text = own && own.given === props.text ? own.text : props.text;
  const { format, together } = props;
  /* the others, where the document is shared: drawn again whenever they do something */
  const [, again] = useState(0);
  useEffect(() => together?.watch(() => again(times => times + 1)), [together]);
  const shared = together?.presence() ?? null;
  /* a participant who may only look is told so where the bar would be, and types in nothing (FR-039) */
  const locked =
    props.locked ??
    (shared?.looks ? 'You may only look at this document: whoever shared it did not let you change it.' : null);
  const others = shared ? shared.others.filter(one => !one.away) : [];
  /* a large text is read a part at a time, and drawn a stretch of blocks at a time, so that the page answers keys in
     between (spec 107, SC-004) */
  const [reads, readMore] = useState(0);
  const blocks = useMemo(() => format.blocks(text), [format, text, reads]);
  useEffect(() => {
    if (!blocks.more) return;
    const timer = setTimeout(() => readMore(times => times + 1), 0);
    return () => clearTimeout(timer);
  }, [blocks]);
  const [drawn, drawMore] = useState(FIRST_DRAWN);
  useEffect(() => {
    if (drawn >= blocks.length) return;
    const timer = setTimeout(() => drawMore(count => count + MORE_DRAWN), 0);
    return () => clearTimeout(timer);
  }, [drawn, blocks.length]);
  const root = useRef<HTMLElement>(null);
  /* what is pending of a change: the block typed in, and the timer that ends the change */
  const pending = useRef<{ element: HTMLElement; timer: number } | null>(null);
  /* what the props are now, for what is called back after they changed */
  const now = useRef({ ...props, text, given: props.text });
  now.current = { ...props, text, given: props.text };
  /* where the caret goes once the view is drawn from what it wrote: the start of the block a paragraph split by Enter
     made, before the next key */
  const caretAfter = useRef<{ index: number; count: number; at: number } | null>(null);
  useLayoutEffect(() => {
    const after = caretAfter.current;
    if (!after || blocks.length <= after.count) return;
    caretAfter.current = null;
    const next = root.current?.querySelector<HTMLElement>(`.rich-block[data-b="${after.index}"]`);
    if (next) {
      next.focus();
      putCaret(next, Math.min(after.at, next.textContent?.length ?? 0));
    }
  });
  /* the paragraph Enter opened at the end of a block: it has no words yet, and a paragraph of no words is no block,
     so it is written once something is typed in it */
  const opened = useRef<{ element: HTMLElement; paragraph: HTMLElement; index: number } | null>(null);
  const writeOwn = (next: string, label: string, from: string): void => {
    now.current.write(next, label, from);
    setOwn({ text: next, given: now.current.given });
  };
  const blocksNow = useRef(blocks);
  blocksNow.current = blocks;

  /* the block an element belongs to, by its place */
  const blockOf = (element: HTMLElement): { block: B; index: number } | undefined => {
    const index = Number(element.dataset.b);
    const block = blocksNow.current[index];
    return block ? { block, index } : undefined;
  };
  /* ends the change of the block typed in, and writes it; answers the text it wrote, or the text as it was */
  const settle = (label = 'Typing'): string => {
    const was = pending.current;
    const { text: current, format: shape, merged } = now.current;
    if (!was) return current;
    clearTimeout(was.timer);
    pending.current = null;
    typing.delete(was.element);
    const open = opened.current?.element === was.element ? opened.current : null;
    if (open) {
      opened.current = null;
      if (!open.paragraph.textContent) open.paragraph.remove();
      else {
        /* the caret stays where it is in the new paragraph, once it is a block of its own */
        const at = caretIn(open.paragraph);
        if (at) caretAfter.current = { index: open.index + 1, count: blocksNow.current.length, at: at.from };
      }
    }
    const found = blockOf(was.element);
    if (!found) return current;
    const inner = was.element.querySelector(':scope > .rich-in') ?? was.element;
    /* a block whose words were all taken out, with no picture or rule left in it, is taken away: an empty heading
       is not kept as a heading of no words */
    const emptied = !inner.textContent?.trim() && !inner.querySelector('img, hr, table, .rich-keep, .rich-alt');
    let next = shape.write(current, found.block, emptied ? [] : shownFrom(inner.childNodes));
    /* the opened paragraph is drawn as a block of its own from now on, also where the block it left did not change */
    if (open?.paragraph.isConnected) open.paragraph.remove();
    /* the block changed meanwhile, as another typed in it where the document is shared (spec 107, FR-036): what was
       typed here is a change of the text it was drawn from, and both changes are kept */
    const base = drawnOf.get(was.element);
    const { start, end } = found.block;
    const there = current.slice(start, end);
    if (merged && base !== undefined && base !== there) {
      const mine = next.slice(start, next.length - (current.length - end));
      next = current.slice(0, start) + merged(base, there, mine) + current.slice(end);
    }
    if (next !== current) writeOwn(next, label, current);
    return next;
  };

  useEffect(() => () => void settle(), []);

  const blockElement = (node: Node | null): HTMLElement | null =>
    node instanceof Element
      ? node.closest<HTMLElement>('.rich-block')
      : (node?.parentElement?.closest<HTMLElement>('.rich-block') ?? null);

  const onInput = (event: Event): void => {
    const element = blockElement(event.target as Node);
    if (!element || locked) return;
    if (pending.current && pending.current.element !== element) settle();
    typing.add(element);
    if (pending.current) clearTimeout(pending.current.timer);
    pending.current = { element, timer: window.setTimeout(() => settle(), QUIET) };
  };

  /* the block the caret is in, and where in it */
  const caretBlock = (): { element: HTMLElement; block: B; index: number; at: { from: number; to: number } } | null => {
    const selection = getSelection();
    const element = blockElement(selection?.anchorNode ?? null);
    if (!element || !root.current?.contains(element)) return null;
    const found = blockOf(element);
    const at = caretIn(element);
    return found && at ? { element, ...found, at } : null;
  };

  const mark = (which: Mark): void => {
    const place = caretBlock();
    if (!place || !place.block.editable) return;
    const command = MARK_COMMAND[which];
    if (command) document.execCommand(command);
    else if (which === 'code') {
      const selection = getSelection();
      if (!selection?.rangeCount || selection.isCollapsed) return;
      const range = selection.getRangeAt(0);
      const code = document.createElement('code');
      code.textContent = range.toString();
      range.deleteContents();
      range.insertNode(code);
    } else if (which === 'link') {
      const selection = getSelection();
      const range = selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
      if (!range || range.collapsed) return;
      const given = (range.startContainer.parentElement?.closest('a') as HTMLElement | null)?.dataset.h ?? '';
      now.current.askLink(given, address => {
        const link = document.createElement('a');
        link.dataset.h = address;
        link.title = address;
        link.textContent = range.toString();
        range.deleteContents();
        range.insertNode(link);
        typing.add(place.element);
        pending.current = { element: place.element, timer: 0 };
        settle('Link');
      });
      return;
    }
    typing.add(place.element);
    if (pending.current && pending.current.element !== place.element) settle();
    pending.current = { element: place.element, timer: 0 };
    settle(BAR.find(button => button.mark === which)!.label);
  };

  const form = (which: Form): void => {
    const written = settle();
    const place = caretBlock();
    if (!place) return;
    const block = now.current.format.blocks(written)[place.index];
    if (!block) return;
    const next = now.current.format.form(written, block, which);
    if (next !== undefined && next !== written)
      writeOwn(next, BAR.find(button => button.form === which)!.label, written);
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (locked) return;
    const z = (event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'z';
    const y = (event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'y';
    if (z || y) {
      event.preventDefault();
      event.stopPropagation();
      settle();
      now.current.undo(y || event.shiftKey);
      return;
    }
    const button = barKey(event);
    if (button) {
      event.preventDefault();
      event.stopPropagation();
      if (button.mark) mark(button.mark);
      else if (button.form) form(button.form);
      return;
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      const place = caretBlock();
      if (!place) return;
      if (place.element.querySelector('pre')) {
        event.preventDefault();
        document.execCommand('insertText', false, '\n');
        return;
      }
      /* a list makes its next item itself; a paragraph or a heading ends there, and what is after the caret is a
         paragraph of its own */
      if (place.element.querySelector('li')) return;
      event.preventDefault();
      const inner = place.element.querySelector(':scope > .rich-in') ?? place.element;
      const selection = getSelection();
      if (!selection?.rangeCount) return;
      const range = selection.getRangeAt(0);
      range.deleteContents();
      const after = document.createRange();
      after.setStart(range.endContainer, range.endOffset);
      after.setEnd(inner, inner.childNodes.length);
      const rest = after.extractContents();
      const paragraph = document.createElement('p');
      paragraph.append(...Array.from(rest.textContent ? rest.childNodes : [document.createTextNode('')]));
      for (const node of Array.from(paragraph.querySelectorAll('h1,h2,h3,h4,h5,h6,p')))
        node.replaceWith(...Array.from(node.childNodes));
      inner.append(paragraph);
      typing.add(place.element);
      if (!paragraph.textContent) {
        /* Enter at the end of a block: the caret goes in the new paragraph, which is written with what is typed in it */
        paragraph.replaceChildren(document.createElement('br'));
        const caret = document.createRange();
        caret.setStart(paragraph, 0);
        selection.removeAllRanges();
        selection.addRange(caret);
        if (pending.current && pending.current.element !== place.element) settle();
        if (pending.current) clearTimeout(pending.current.timer);
        opened.current = { element: place.element, paragraph, index: place.index };
        pending.current = { element: place.element, timer: window.setTimeout(() => settle(), QUIET) };
        return;
      }
      if (pending.current && pending.current.element !== place.element) settle();
      pending.current = { element: place.element, timer: 0 };
      caretAfter.current = { index: place.index + 1, count: blocksNow.current.length, at: 0 };
      settle('Typing');
    }
  };

  const onClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement;
    const link = target.closest<HTMLElement>('a[data-h]');
    if (link && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      now.current.follow(link.dataset.h ?? '', { x: event.clientX, y: event.clientY });
      return;
    }
    if (target instanceof HTMLInputElement && target.type === 'checkbox') {
      const element = blockElement(target);
      if (!element || locked) {
        event.preventDefault();
        return;
      }
      if (pending.current && pending.current.element !== element) settle();
      typing.add(element);
      pending.current = { element, timer: 0 };
      settle(target.checked ? 'Tick' : 'Untick');
    }
  };

  const onFocusOut = (event: FocusEvent): void => {
    const element = blockElement(event.target as Node);
    if (!element) return;
    if (pending.current?.element === element) settle();
    else typing.delete(element);
  };

  /* where the caret is: told to whoever asked, and to the others where the document is shared (FR-037) */
  const reported = useRef<string | null>(null);
  const onSelection = (): void => {
    const place = caretBlock();
    const at = place ? { block: place.index, ...place.at } : null;
    now.current.caret?.(at);
    const tell = now.current.together;
    if (tell?.presence()) {
      const line = caretLine(at);
      if (line !== reported.current) tell.report({ live: (reported.current = line) });
    }
  };
  useEffect(() => {
    if (!props.caret && !together) return;
    document.addEventListener('selectionchange', onSelection);
    return () => document.removeEventListener('selectionchange', onSelection);
  }, [props.caret, together]);

  /* the context menu of the document: Collaborate, where the page offers it; elsewhere the browser's own */
  const onContextMenu = (event: MouseEvent): void => {
    const entry = together?.offer();
    if (!entry || !props.menu) return;
    event.preventDefault();
    props.menu([entry], event.clientX, event.clientY);
  };

  /* a paste is its text: nothing of what was copied comes in as HTML */
  const onPaste = (event: ClipboardEvent): void => {
    event.preventDefault();
    document.execCommand('insertText', false, event.clipboardData?.getData('text/plain') ?? '');
  };

  return (
    <div class={'tool rich' + (props.className ? ' ' + props.className : '')}>
      {/* the bar of formats stays where it is while the document area tweens, over the document as the controls of a
         canvas are */}
      <Steady>
        {locked ? (
          <div class="rich-head rich-locked">{locked}</div>
        ) : (
          <div class="rich-head rich-bar" role="toolbar" aria-label="Formats">
            {BAR.filter(button => !button.form || format.forms.includes(button.form)).map(button => (
              <button
                key={button.label}
                type="button"
                class={'rich-button rich-' + (button.mark ?? button.form)}
                title={`${button.label} (${button.keys})`}
                aria-label={button.label}
                onMouseDown={event => event.preventDefault()}
                onClick={() => (button.mark ? mark(button.mark) : form(button.form!))}
              >
                {button.icon}
              </button>
            ))}
          </div>
        )}
      </Steady>
      <div class="scroll">
        <article
          ref={root}
          class={blocks.length > MANY ? 'prose rich-doc rich-many' : 'prose rich-doc'}
          style={props.width ? `max-width:${props.width}px` : undefined}
          onInput={onInput}
          onKeyDown={onKeyDown}
          onClick={onClick}
          onFocusOut={onFocusOut}
          onPaste={onPaste}
          onContextMenu={onContextMenu}
        >
          {blocks.slice(0, drawn).map((block, index) => (
            <KeptBlock
              key={index}
              index={index}
              source={text.slice(block.start, block.end)}
              nodes={() => format.shown(block, text)}
              editable={block.editable && !locked}
              type={block.type}
              picture={props.picture}
              extra={
                others.length || props.extra ? (
                  <>
                    {props.extra?.(index)}
                    {others.length ? <Carets index={index} others={others} /> : null}
                  </>
                ) : undefined
              }
            />
          ))}
        </article>
      </div>
      {shared ? <PresenceRow presence={shared} follow={id => together?.follow(id)} /> : null}
    </div>
  );
}
