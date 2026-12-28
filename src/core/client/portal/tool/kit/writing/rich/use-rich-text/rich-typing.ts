/* Typing in a rich text box: the caret, the marks and the forms of a line, and the keys. */
import { BAR, type Form, MARK_COMMAND, type Mark, QUIET, type RichBlock, barKey, caretIn, typesIn } from '../../rich';
import { present } from '../../../../../../../platform/present';
import { caretElement, cellBelow, codeLine, crossed, emptyItem, quoteParagraph } from '../../rich-keys';
import type { RichState } from './rich-state';

/** What the other parts of the page take from here. */
export interface RichTypingParts<B extends RichBlock> {
  readonly caretBlock: () => { element: HTMLElement; block: B; index: number; at: { from: number; to: number } } | null;
  readonly onInput: (event: Event) => void;
  readonly mark: (which: Mark) => void;
  readonly form: (which: Form) => void;
  readonly onKeyDown: (event: KeyboardEvent) => void;
}

/** Typing in a rich text box: the caret, the marks and the forms of a line, and the keys. */
export function makeRichTyping<B extends RichBlock>({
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
}: RichState<B>): RichTypingParts<B> {
  /* a block was changed: the change ends once nothing is typed for a moment */
  const touched = (element: HTMLElement): void => {
    goal.current.x = null;
    undone.current = null;
    if (pending.current && pending.current.element !== element) {
      settle();
    }
    typesIn(element);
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
        typesIn(place.element);
        pending.current = { element: place.element, timer: 0 };
        settle('Link');
      });
      return;
    }
    typesIn(place.element);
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
        shown: Array.from(root.current?.querySelectorAll('.rich-block') ?? [], block => block.textContent),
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
    typesIn(place.element);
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
  return { caretBlock, onInput, mark, form, onKeyDown };
}
