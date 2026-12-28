/* The text of a rich text box as it is drawn and as it was typed, and when what was typed is given on. */
import { type Dispatch, type StateUpdater, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  FIRST_DRAWN,
  MORE_DRAWN,
  type RichBlock,
  type RichFormat,
  type RichProps,
  caretIn,
  drawnIn,
  putCaret,
  shownFrom,
  typedOut,
} from '../../rich';
import { nth } from '../../../../../../../platform/present';
import type { RefObject } from 'preact';
import type { RichTogether } from '../../../together/carets';
import type { Collaborator, Presence } from '../../../../../../contract/contract';

/** What the other parts of the page take from here. */
export interface RichState<B extends RichBlock> {
  readonly goal: RefObject<{ x: number | null }>;
  readonly undone: RefObject<{ text: string; shown: string[] } | null>;
  readonly pending: RefObject<{ element: HTMLElement; timer: number } | null>;
  readonly settle: (label?: string, quiet?: boolean, leaving?: boolean) => string;
  readonly blockElement: (node: Node | null) => HTMLElement | null;
  readonly locked: string | null;
  readonly root: RefObject<HTMLElement | null>;
  readonly blockOf: (element: HTMLElement) => { block: B; index: number } | undefined;
  readonly now: RefObject<RichProps<B> & { readonly given: string }>;
  readonly writeOwn: (next: string, label: string, from: string) => void;
  readonly drawAgain: (index: number) => void;
  readonly setOwn: Dispatch<StateUpdater<{ text: string; given: string; passed: readonly string[] } | null>>;
  readonly grew: RefObject<{ from: number; by: number; count: number } | null>;
  readonly caretAfter: RefObject<{ index: number; count: number; at: number; spills?: boolean } | null>;
  readonly opened: RefObject<{ element: HTMLElement; paragraph: HTMLElement; index: number; before: boolean } | null>;
  readonly blocksNow: RefObject<B[] & { readonly more?: boolean }>;
  readonly together: RichTogether | undefined;
  readonly text: string;
  readonly format: RichFormat<B>;
  readonly shared: Presence | null;
  readonly others: Collaborator[];
  readonly blocks: B[] & { readonly more?: boolean };
  readonly drawn: number;
  readonly redrawn: { index: number; times: number };
}

/** The text of a rich text box as it is drawn and as it was typed, and when what was typed is given on. */
export function useRichState<B extends RichBlock>(props: RichProps<B>): RichState<B> {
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
    const own = next?.textContent.length ?? 0;
    if (after.spills && at > own) {
      next = blockAt(after.index + 1) ?? next;
      at -= own;
    }
    if (next) {
      next.focus();
      putCaret(next, Math.min(at, next.textContent.length));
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
    if (index > 0 && end <= nth(blocks, index).start) {
      index--;
    }
    const element = root.current?.querySelector<HTMLElement>(`.rich-block[data-b="${index}"]`);
    if (!element?.isContentEditable) {
      return;
    }
    const now = element.textContent;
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
    const emptied = !inner.textContent.trim() && !inner.querySelector('img, hr, table, .rich-keep, .rich-alt');
    const open = opened.current?.element === was.element ? opened.current : null;
    const waits =
      !!open &&
      quiet &&
      !emptied &&
      !open.paragraph.textContent &&
      open.paragraph.contains(getSelection()?.anchorNode ?? null);
    if (!waits) {
      typedOut(was.element);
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
    const base = drawnIn(was.element);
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
  return {
    goal,
    undone,
    pending,
    settle,
    blockElement,
    locked,
    root,
    blockOf,
    now,
    writeOwn,
    drawAgain,
    setOwn,
    grew,
    caretAfter,
    opened,
    blocksNow,
    together,
    text,
    format,
    shared,
    others,
    blocks,
    drawn,
    redrawn,
  };
}
