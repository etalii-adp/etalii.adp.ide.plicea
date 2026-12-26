/* What the template rich.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import type { Presence, Collaborator } from '../../../contract/contract';
import type { RefObject } from 'preact';
import type { ComponentChild } from 'preact';
import { type RichTogether, placeOf, caretLine } from './carets';
import { caretElement, cellBelow, codeLine, crossed, emptyItem, quoteParagraph } from './rich-keys';
import type { MenuEntry } from '../../popups';
import { useState, useEffect, useMemo, useRef, useLayoutEffect } from 'preact/hooks';
import { present } from '../../../../platform/present';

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
      shown.push({ tag: 'img', attrs: { ...attrs, alt: attrs.alt ?? node.textContent ?? '' }, children: [] });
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
  while (last >= 0 && shown[last].tag === '#text' && !shown[last].text) {
    last--;
  }
  if (last >= 0 && shown[last].tag === 'br' && !shown[last].attrs['data-r']) {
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
  picture?: (address: string) => Promise<string | undefined>;
  extra?: ComponentChild;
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
        img.setAttribute('alt', alt.textContent ?? '');
      }
      img.contentEditable = 'false';
      img.src = src;
      alt.replaceWith(img);
    });
  }
}

/* the elements of the blocks a person is typing in, which no change of theirs draws over */
export const typing = new WeakSet<HTMLElement>();

/* the text each block was drawn from: what a person typed in it is a change of that text */
export const drawnOf = new WeakMap<HTMLElement, string>();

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
    const last = rest[rest.length - 1].toLowerCase();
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

/* what RichText shows and what its events do, worked out before it is drawn */
export function useRichText<B extends RichBlock>(props: RichProps<B>): DrawnRichText<B> {
  /* what this view wrote itself is shown at once, before the page draws it again: a paragraph split by Enter is two
     blocks for the next key, and a block a person emptied is gone */
  const [own, setOwn] = useState<{ text: string; given: string; passed: readonly string[] } | null>(null);
  /* it holds until the page shows it, or shows a text this view did not write on the way to it: after Undo the page
     shows the text it was made from again, and that is then the text and not what was written */
  const mine = own && (own.given === props.text || own.passed.includes(props.text)) ? own : null;
  const text = mine ? mine.text : props.text;
  useEffect(() => {
    if (own && (!mine || props.text === own.text)) {
      setOwn(null);
    }
  }, [own, props.text]);
  /* a block drawn again from its text although that text did not change: what its element holds is no longer what
     the text says, as after a change of it that made a block of its own, or that Undo took back before it was shown */
  const [redrawn, setRedrawn] = useState({ index: -1, times: 0 });
  const drawAgain = (index: number): void => {
    setRedrawn(was => ({ index, times: was.times + 1 }));
  };
  const { format, together } = props;
  /* the others, where the document is shared: drawn again whenever they do something */
  const [, again] = useState(0);
  useEffect(
    () =>
      together?.watch(() => {
        again(times => times + 1);
      }),
    [together],
  );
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
    if (!blocks.more) {
      return;
    }
    const timer = setTimeout(() => {
      readMore(times => times + 1);
    }, 0);
    return () => {
      clearTimeout(timer);
    };
  }, [blocks]);
  const [drawn, drawMore] = useState(FIRST_DRAWN);
  useEffect(() => {
    if (drawn >= blocks.length) {
      return;
    }
    const timer = setTimeout(() => {
      drawMore(count => count + MORE_DRAWN);
    }, 0);
    return () => {
      clearTimeout(timer);
    };
  }, [drawn, blocks.length]);
  const root = useRef<HTMLElement>(null);
  /* what is pending of a change: the block typed in, and the timer that ends the change */
  const pending = useRef<{ element: HTMLElement; timer: number } | null>(null);
  /* what the props are now, for what is called back after they changed */
  const now = useRef({ ...props, text, given: props.text });
  now.current = { ...props, text, given: props.text };
  /* where the caret goes once the view is drawn from what it wrote: the start of the block a paragraph split by Enter
     made, before the next key */
  const caretAfter = useRef<{ index: number; count: number; at: number; spills?: boolean } | null>(null);
  useLayoutEffect(() => {
    const after = caretAfter.current;
    if (!after || blocks.length <= after.count) {
      return;
    }
    caretAfter.current = null;
    const blockAt = (index: number): HTMLElement | null =>
      root.current?.querySelector<HTMLElement>(`.rich-block[data-b="${index}"]`) ?? null;
    let next = blockAt(after.index);
    let at = after.at;
    /* the caret was in words that are a block of their own now: it goes on there, as far in as it was */
    const own = next?.textContent?.length ?? 0;
    if (after.spills && at > own) {
      next = blockAt(after.index + 1) ?? next;
      at -= own;
    }
    if (next) {
      next.focus();
      putCaret(next, Math.min(at, next.textContent?.length ?? 0));
    }
  });
  /* Undo or Redo by its key: the text it was asked on, and what each block showed then. Once the text is another, the
     caret goes to the end of what changed, where a person goes on typing. */
  const undone = useRef<{ text: string; shown: string[] } | null>(null);
  useLayoutEffect(() => {
    const was = undone.current;
    if (!was || was.text === text) {
      return;
    }
    undone.current = null;
    const most = Math.min(was.text.length, text.length);
    let head = 0;
    while (head < most && was.text[head] === text[head]) {
      head++;
    }
    let tail = 0;
    while (tail < most - head && was.text[was.text.length - 1 - tail] === text[text.length - 1 - tail]) {
      tail++;
    }
    const end = text.length - tail;
    let index = blocks.findIndex(block => end <= block.end);
    index = index < 0 ? blocks.length - 1 : index;
    /* what changed ends before the block: a block was taken away there, and the caret goes to the end of the one
       before it */
    if (index > 0 && end <= blocks[index].start) {
      index--;
    }
    const element = root.current?.querySelector<HTMLElement>(`.rich-block[data-b="${index}"]`);
    if (!element?.isContentEditable) {
      return;
    }
    const now = element.textContent ?? '';
    const before = was.shown.length === blocks.length ? was.shown[index] : undefined;
    let same = 0;
    if (before !== undefined && before !== now) {
      const least = Math.min(before.length, now.length);
      while (same < least && before[before.length - 1 - same] === now[now.length - 1 - same]) {
        same++;
      }
    }
    element.focus();
    putCaret(element, now.length - same);
  });
  /* the paragraph Enter opened at the end of a block, or before its first word: it has no words yet, and a paragraph
     of no words is no block, so it is written once something is typed in it; until then it is kept for as long as
     the caret is in it */
  const opened = useRef<{ element: HTMLElement; paragraph: HTMLElement; index: number; before: boolean } | null>(null);
  /* the blocks a change made that was written as the caret left its block: the block it was in, how many more there
     are, and how many there were */
  const grew = useRef<{ from: number; by: number; count: number } | null>(null);
  /* where across the page the caret goes on while Up or Down passes one block after another */
  const goal = useRef<{ x: number | null }>({ x: null });
  const writeOwn = (next: string, label: string, from: string): void => {
    now.current.write(next, label, from);
    const given = now.current.given;
    setOwn(was => ({ text: next, given, passed: was?.given === given ? [...was.passed, was.text] : [] }));
  };
  const blocksNow = useRef(blocks);
  blocksNow.current = blocks;

  /* the block an element belongs to, by its place */
  const blockOf = (element: HTMLElement): { block: B; index: number } | undefined => {
    const index = Number(element.dataset.b);
    const block = blocksNow.current[index];
    return block ? { block, index } : undefined;
  };
  /* ends the change of the block typed in, and writes it; answers the text it wrote, or the text as it was. Where
     it ends because nothing was typed for a moment (quiet), a paragraph Enter opened that the caret is still in is
     kept for what is typed in it next. */
  const settle = (label = 'Typing', quiet = false, leaving = false): string => {
    const was = pending.current;
    const { text: current, format: shape, merged } = now.current;
    if (!was) {
      return current;
    }
    clearTimeout(was.timer);
    pending.current = null;
    const inner = was.element.querySelector(':scope > .rich-in') ?? was.element;
    /* a block whose words were all taken out, with no picture or rule left in it, is taken away: an empty heading
       is not kept as a heading of no words */
    const emptied = !inner.textContent?.trim() && !inner.querySelector('img, hr, table, .rich-keep, .rich-alt');
    const open = opened.current?.element === was.element ? opened.current : null;
    const waits =
      !!open &&
      quiet &&
      !emptied &&
      !open.paragraph.textContent &&
      open.paragraph.contains(getSelection()?.anchorNode ?? null);
    if (!waits) {
      typing.delete(was.element);
    }
    if (open && !waits) {
      opened.current = null;
      if (!open.paragraph.textContent) {
        open.paragraph.remove();
      } else {
        /* the caret stays where it is in the new paragraph, once it is a block of its own */
        const at = leaving ? null : caretIn(open.paragraph);
        if (at) {
          caretAfter.current = {
            index: open.before ? open.index : open.index + 1,
            count: blocksNow.current.length,
            at: at.from,
          };
        }
      }
    }
    const found = blockOf(was.element);
    if (!found) {
      return current;
    }
    const held = Array.from(inner.childNodes).filter(node => !waits || node !== open.paragraph);
    let next = shape.write(current, found.block, emptied ? [] : shownFrom(held));
    /* the opened paragraph is drawn as a block of its own from now on, also where the block it left did not change */
    if (!waits && open?.paragraph.isConnected) {
      open.paragraph.remove();
    }
    /* the block changed meanwhile, as another typed in it where the document is shared (spec 107, FR-036): what was
       typed here is a change of the text it was drawn from, and both changes are kept */
    const base = drawnOf.get(was.element);
    const { start, end } = found.block;
    const there = current.slice(start, end);
    if (merged && base !== undefined && base !== there) {
      const mine = next.slice(start, next.length - (current.length - end));
      next = current.slice(0, start) + merged(base, there, mine) + current.slice(end);
    }
    if (next !== current) {
      /* what was typed made more than the block it was typed in, as words after a table are a paragraph: the block is
         drawn again as what it is now, without them, and they show once, as the block they became */
      const placed = caretAfter.current?.count === blocksNow.current.length;
      const more = shape.blocks(next).length - blocksNow.current.length;
      /* the caret left for another block, which is further down once the blocks made here are drawn */
      grew.current = leaving && more > 0 ? { from: found.index, by: more, count: blocksNow.current.length } : null;
      if (!(open && !waits) && !placed && more > 0) {
        const at = leaving ? null : caretIn(was.element);
        if (at) {
          caretAfter.current = { index: found.index, count: blocksNow.current.length, at: at.from, spills: true };
        }
        drawAgain(found.index);
      }
      writeOwn(next, label, current);
    }
    return next;
  };

  useEffect(() => () => void settle(), []);

  const blockElement = (node: Node | null): HTMLElement | null =>
    node instanceof Element
      ? node.closest<HTMLElement>('.rich-block')
      : (node?.parentElement?.closest<HTMLElement>('.rich-block') ?? null);

  /* a block was changed: the change ends once nothing is typed for a moment */
  const touched = (element: HTMLElement): void => {
    goal.current.x = null;
    undone.current = null;
    if (pending.current && pending.current.element !== element) {
      settle();
    }
    typing.add(element);
    if (pending.current) {
      clearTimeout(pending.current.timer);
    }
    pending.current = { element, timer: window.setTimeout(() => settle('Typing', true), QUIET) };
  };

  const onInput = (event: Event): void => {
    const element = blockElement(event.target as Node);
    if (!element || locked) {
      return;
    }
    touched(element);
  };

  /* the block the caret is in, and where in it */
  const caretBlock = (): { element: HTMLElement; block: B; index: number; at: { from: number; to: number } } | null => {
    const selection = getSelection();
    const element = blockElement(selection?.anchorNode ?? null);
    if (!element || !root.current?.contains(element)) {
      return null;
    }
    const found = blockOf(element);
    const at = caretIn(element);
    return found && at ? { element, ...found, at } : null;
  };

  const mark = (which: Mark): void => {
    const place = caretBlock();
    if (!place || !place.block.editable) {
      return;
    }
    const command = MARK_COMMAND[which];
    if (command) {
      document.execCommand(command);
    } else if (which === 'code') {
      const selection = getSelection();
      if (!selection?.rangeCount || selection.isCollapsed) {
        return;
      }
      const range = selection.getRangeAt(0);
      const code = document.createElement('code');
      code.textContent = range.toString();
      range.deleteContents();
      range.insertNode(code);
    } else if (which === 'link') {
      const selection = getSelection();
      const range = selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
      if (!range || range.collapsed) {
        return;
      }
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
    if (pending.current && pending.current.element !== place.element) {
      settle();
    }
    pending.current = { element: place.element, timer: 0 };
    settle(
      present(
        BAR.find(button => button.mark === which),
        'BAR.find(button => button.mark === which)',
      ).label,
    );
  };

  const form = (which: Form): void => {
    const written = settle();
    const place = caretBlock();
    if (!place) {
      return;
    }
    const block = now.current.format.blocks(written)[place.index];
    if (!block) {
      return;
    }
    const next = now.current.format.form(written, block, which);
    if (next !== undefined && next !== written) {
      writeOwn(
        next,
        present(
          BAR.find(button => button.form === which),
          'BAR.find(button => button.form === which)',
        ).label,
        written,
      );
    }
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (locked) {
      return;
    }
    const z = (event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'z';
    const y = (event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'y';
    if (z || y) {
      event.preventDefault();
      event.stopPropagation();
      /* what was typed just now is written first, so that it is the step taken back; the block it was typed in is
         drawn again from the text, which may be the text it was drawn from before */
      const typed = pending.current?.element;
      const written = settle();
      const index = typed ? Number(typed.dataset.b) : -1;
      if (index >= 0) {
        drawAgain(index);
      }
      setOwn(null);
      undone.current = {
        text: written,
        shown: Array.from(root.current?.querySelectorAll('.rich-block') ?? [], block => block.textContent ?? ''),
      };
      now.current.undo(y || event.shiftKey);
      return;
    }
    const button = barKey(event);
    if (button) {
      event.preventDefault();
      event.stopPropagation();
      if (button.mark) {
        mark(button.mark);
      } else if (button.form) {
        form(button.form);
      }
      return;
    }
    const plain = !event.ctrlKey && !event.metaKey && !event.altKey;
    /* an arrow key at the edge of a block goes on in the block beside it */
    if (plain && !event.shiftKey && event.key.startsWith('Arrow')) {
      const place = caretBlock();
      grew.current = null;
      if (place && crossed(place.element, event.key, goal.current)) {
        event.preventDefault();
        /* leaving wrote what was typed, and that made a block: the block the caret went to is drawn further down */
        const made = grew.current as { from: number; by: number; count: number } | null;
        const went = made ? caretBlock() : null;
        if (made && went && went.index > made.from) {
          caretAfter.current = { index: went.index + made.by, count: made.count, at: went.at.from };
        }
      }
      return;
    }
    goal.current.x = null;
    if (event.key !== 'Enter' || !plain) {
      return;
    }
    const place = caretBlock();
    const at = caretElement();
    if (!place || !at) {
      return;
    }
    const selection = getSelection();
    const inner = place.element.querySelector(':scope > .rich-in') ?? place.element;
    if (at.closest('pre')) {
      /* a line of code, with Shift too */
      event.preventDefault();
      codeLine(present(at.closest('pre'), "at.closest('pre')"));
      touched(place.element);
      return;
    }
    const cell = at.closest<HTMLTableCellElement>('td, th');
    if (cell) {
      /* a cell holds one line: Enter goes to the cell below */
      event.preventDefault();
      if (!event.shiftKey && cellBelow(cell)) {
        touched(place.element);
      }
      return;
    }
    if (event.shiftKey) {
      /* a line break within a paragraph is the browser's; a heading holds one line */
      if (at.closest('h1, h2, h3, h4, h5, h6')) {
        event.preventDefault();
      }
      return;
    }
    const item = at.closest<HTMLElement>('li');
    if (item) {
      /* a list makes its next item itself; an item of no words ends the list */
      const ended = emptyItem(item);
      if (!ended) {
        return;
      }
      if (ended === 'next') {
        event.preventDefault();
        touched(place.element);
        return;
      }
      selection?.collapse(inner, inner.childNodes.length);
    }
    const quote = at.closest<HTMLElement>('blockquote');
    const quoted = quote && !item ? at.closest<HTMLElement>('p') : null;
    if (quote && quoted && quote.contains(quoted)) {
      if (quoteParagraph(quoted, quote) === 'split') {
        event.preventDefault();
        touched(place.element);
        return;
      }
      selection?.collapse(inner, inner.childNodes.length);
    }
    /* a paragraph or a heading ends there, and what is after the caret is a paragraph of its own */
    event.preventDefault();
    if (!selection?.rangeCount) {
      return;
    }
    const range = selection.getRangeAt(0);
    /* Enter before the first word of a block opens a paragraph before it, and the block stays what it is */
    const before = range.collapsed && !!inner.textContent && caretIn(place.element)?.from === 0;
    range.deleteContents();
    const paragraph = document.createElement('p');
    if (!before) {
      const after = document.createRange();
      after.setStart(range.endContainer, range.endOffset);
      after.setEnd(inner, inner.childNodes.length);
      const rest = after.extractContents();
      paragraph.append(...Array.from(rest.textContent ? rest.childNodes : [document.createTextNode('')]));
      for (const node of Array.from(paragraph.querySelectorAll('h1,h2,h3,h4,h5,h6,p'))) {
        node.replaceWith(...Array.from(node.childNodes));
      }
      inner.append(paragraph);
    } else {
      inner.prepend(paragraph);
    }
    typing.add(place.element);
    if (!paragraph.textContent) {
      /* the caret goes in the new paragraph, which is written with what is typed in it */
      paragraph.replaceChildren(document.createElement('br'));
      const caret = document.createRange();
      caret.setStart(paragraph, 0);
      selection.removeAllRanges();
      selection.addRange(caret);
      touched(place.element);
      opened.current = { element: place.element, paragraph, index: place.index, before };
      return;
    }
    if (pending.current && pending.current.element !== place.element) {
      settle();
    }
    if (pending.current) {
      clearTimeout(pending.current.timer);
    }
    pending.current = { element: place.element, timer: 0 };
    caretAfter.current = { index: place.index + 1, count: blocksNow.current.length, at: 0 };
    settle('Typing');
  };

  const onClick = (event: MouseEvent): void => {
    goal.current.x = null;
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
      if (pending.current && pending.current.element !== element) {
        settle();
      }
      typing.add(element);
      pending.current = { element, timer: 0 };
      settle(target.checked ? 'Tick' : 'Untick');
    }
  };

  const onFocusOut = (event: FocusEvent): void => {
    const element = blockElement(event.target as Node);
    if (!element) {
      return;
    }
    if (pending.current?.element === element) {
      settle('Typing', false, true);
    } else {
      /* a paragraph Enter opened in it, in which nothing was typed, goes with the caret */
      if (opened.current?.element === element) {
        opened.current.paragraph.remove();
        opened.current = null;
      }
      typing.delete(element);
    }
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
      if (line !== reported.current) {
        tell.report({ live: (reported.current = line) });
      }
    }
  };
  useEffect(() => {
    if (!props.caret && !together) {
      return;
    }
    document.addEventListener('selectionchange', onSelection);
    return () => {
      document.removeEventListener('selectionchange', onSelection);
    };
  }, [props.caret, together]);

  /* the context menu of the document: Collaborate, where the page offers it; elsewhere the browser's own */
  const onContextMenu = (event: MouseEvent): void => {
    const entry = together?.offer();
    if (!entry || !props.menu) {
      return;
    }
    event.preventDefault();
    props.menu([entry], event.clientX, event.clientY);
  };

  /* a paste is its text: nothing of what was copied comes in as HTML */
  const onPaste = (event: ClipboardEvent): void => {
    event.preventDefault();
    document.execCommand('insertText', false, event.clipboardData?.getData('text/plain') ?? '');
  };
  return {
    text,
    format,
    together,
    shared,
    locked,
    others,
    blocks,
    drawn,
    again: redrawn,
    root,
    onInput,
    mark,
    form,
    onKeyDown,
    onClick,
    onFocusOut,
    onContextMenu,
    onPaste,
    props,
  };
}
