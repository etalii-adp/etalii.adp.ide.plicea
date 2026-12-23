/* What the keys of a rich view do where the browser's own answer is not what a person expects of one document
   (rich.ts calls these): each block is typed in as an element of its own, so the browser keeps the caret inside the
   block it is in, and takes Enter for a new line of that element whatever the block is. Here the arrow keys go on
   into the block beside it, and Enter is a line of code in a code block, the cell below in a table and a paragraph of
   the quote in a quote. Nothing here knows a tool or writes a document: it changes what the block's element holds and
   where the caret is. */
import { placeOf } from './carets';

/* where the caret is drawn on the page */
function caretRect(range: Range): DOMRect | null {
  const direct = range.getClientRects()[0] as DOMRect | undefined;
  if (direct) {
    return direct;
  }
  const { startContainer: node, startOffset: offset } = range;
  if (node.nodeType === Node.TEXT_NODE) {
    /* a caret between two letters that has no place of its own is where the letter after it starts, or where the one
       before it ends */
    const probe = document.createRange();
    const length = node.textContent?.length ?? 0;
    if (offset < length) {
      probe.setStart(node, offset);
      probe.setEnd(node, offset + 1);
      const after = probe.getClientRects()[0] as DOMRect | undefined;
      if (after) {
        return new DOMRect(after.left, after.top, 0, after.height);
      }
    }
    if (offset > 0) {
      probe.setStart(node, offset - 1);
      probe.setEnd(node, offset);
      const before = Array.from(probe.getClientRects()).pop();
      if (before) {
        return new DOMRect(before.right, before.top, 0, before.height);
      }
    }
    return node.parentElement?.getBoundingClientRect() ?? null;
  }
  const child = node.childNodes[offset] ?? node.childNodes[offset - 1];
  const element = child instanceof Element ? child : node instanceof Element ? node : null;
  return element?.getBoundingClientRect() ?? null;
}

/* Whether the caret is on the first line of its block (up) or on its last: a step of one line, as the key would make
   it, leaves it on the line it was on. The step is taken back, so that a key that stays in the block is the
   browser's own. */
function onEdgeLine(selection: Selection, up: boolean): boolean {
  const { anchorNode, anchorOffset } = selection;
  if (!anchorNode) {
    return false;
  }
  const before = caretRect(selection.getRangeAt(0));
  selection.modify('move', up ? 'backward' : 'forward', 'line');
  const after = selection.rangeCount ? caretRect(selection.getRangeAt(0)) : null;
  selection.collapse(anchorNode, anchorOffset);
  if (!before || !after) {
    return true;
  }
  const middle = after.top + after.height / 2;
  return up ? middle >= before.top : middle <= before.bottom;
}

/* the block before or after a block that a person types in: one that is only shown, as a rule is, is passed */
function neighbour(block: HTMLElement, before: boolean): HTMLElement | null {
  const step = (row: Element | null | undefined): Element | null =>
    (before ? row?.previousElementSibling : row?.nextElementSibling) ?? null;
  for (let row = step(block.parentElement); row; row = step(row)) {
    const found = row.querySelector<HTMLElement>(':scope > .rich-block');
    if (found?.isContentEditable) {
      return found;
    }
  }
  return null;
}

/* the place in the text that is drawn at a point of the page */
function placeAt(x: number, y: number): { node: Node; offset: number } | null {
  const at = document.caretPositionFromPoint(x, y);
  return at ? { node: at.offsetNode, offset: at.offset } : null;
}

/* puts the caret in a block or in a cell of a table, on its first line or on its last, as near to x as its words
   allow */
function caretOnLine(block: HTMLElement, x: number, last: boolean): void {
  block.scrollIntoView({ block: 'nearest' });
  block.closest<HTMLElement>('.rich-block')?.focus({ preventScroll: true });
  const edge = placeOf(block, last ? (block.textContent?.length ?? 0) : 0);
  const range = document.createRange();
  range.setStart(edge.node, edge.offset);
  const line = caretRect(range);
  const box = block.getBoundingClientRect();
  let place = edge;
  if (line?.height) {
    const found = placeAt(Math.min(Math.max(x, box.left + 1), box.right - 1), line.top + line.height / 2);
    const within = found?.node instanceof HTMLElement ? found.node : found?.node.parentElement;
    if (found && within && block.contains(within) && within.isContentEditable) {
      place = found;
    }
  }
  getSelection()?.collapse(place.node, place.offset);
}

/* the caret's place in the text content of an element, where nothing is selected */
function caretOffset(block: HTMLElement, selection: Selection): number {
  const range = document.createRange();
  range.setStart(block, 0);
  range.setEnd(selection.anchorNode ?? block, selection.anchorNode ? selection.anchorOffset : 0);
  return range.toString().length;
}

/* the element the caret is in */
export function caretElement(): HTMLElement | null {
  const node = getSelection()?.anchorNode;
  return node instanceof HTMLElement ? node : (node?.parentElement ?? null);
}

/* The arrow keys at the edge of a block: Up on its first line and Down on its last go on in the block beside it, at
   the place across the page the caret was at, and Left at its start and Right at its end go to the end and the start
   of that block. goal keeps the place across the page while one block after another is passed, as a heading of two
   words is on the way down a page. Answers whether the caret went to another block; where it did not, the key is the
   browser's own. */
export function crossed(block: HTMLElement, key: string, goal: { x: number | null }): boolean {
  const selection = getSelection();
  if (!selection?.rangeCount || !selection.isCollapsed || !block.contains(selection.anchorNode)) {
    goal.x = null;
    return false;
  }
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    goal.x = null;
    const forward = key === 'ArrowRight';
    const at = caretOffset(block, selection);
    if (forward ? at < (block.textContent?.length ?? 0) : at > 0) {
      return false;
    }
    const next = neighbour(block, !forward);
    if (!next) {
      return false;
    }
    next.scrollIntoView({ block: 'nearest' });
    next.focus({ preventScroll: true });
    const place = placeOf(next, forward ? 0 : (next.textContent?.length ?? 0));
    selection.collapse(place.node, place.offset);
    return true;
  }
  const up = key === 'ArrowUp';
  /* in a table the keys go by its rows, to the cell above or below; from its first and last row they go on */
  const cell = caretElement()?.closest<HTMLTableCellElement>('td, th');
  const rows = Array.from(cell?.closest('table')?.rows ?? []);
  const row = cell ? rows[rows.indexOf(cell.parentElement as HTMLTableRowElement) + (up ? -1 : 1)] : undefined;
  if (cell && row) {
    const beside = row.cells[Math.min(cell.cellIndex, row.cells.length - 1)] as HTMLTableCellElement | undefined;
    if (!beside) {
      return false;
    }
    goal.x ??= caretRect(selection.getRangeAt(0))?.left ?? cell.getBoundingClientRect().left;
    caretOnLine(beside, goal.x, up);
    return true;
  }
  const next = cell || onEdgeLine(selection, up) ? neighbour(block, up) : null;
  if (!next) {
    goal.x = null;
    return false;
  }
  goal.x ??= caretRect(selection.getRangeAt(0))?.left ?? block.getBoundingClientRect().left;
  caretOnLine(next, goal.x, up);
  return true;
}

/* Enter in a code block is a new line of code, as a text and not as an element of its own. A line that ends the code
   is drawn only where a line end follows it, so the last line gets one. */
export function codeLine(pre: HTMLElement): void {
  const selection = getSelection();
  if (!selection?.rangeCount) {
    return;
  }
  const range = selection.getRangeAt(0);
  range.deleteContents();
  const rest = document.createRange();
  rest.setStart(range.endContainer, range.endOffset);
  rest.setEnd(pre, pre.childNodes.length);
  const line = document.createTextNode(rest.toString() ? '\n' : '\n\n');
  range.insertNode(line);
  selection.collapse(line, 1);
}

/* Enter in a cell of a table goes to the cell below it; below the last row it makes a row of empty cells first.
   Answers whether it made one. */
export function cellBelow(cell: HTMLTableCellElement): boolean {
  const row = cell.parentElement;
  const table = cell.closest('table');
  if (!(row instanceof HTMLTableRowElement) || !table) {
    return false;
  }
  const column = Array.from(row.cells).indexOf(cell);
  const rows = Array.from(table.rows);
  let below = rows[rows.indexOf(row) + 1] as HTMLTableRowElement | undefined;
  const made = !below;
  if (!below) {
    below = document.createElement('tr');
    below.append(...Array.from(row.cells, () => document.createElement('td')));
    (row.parentElement instanceof HTMLTableSectionElement && row.parentElement.tagName === 'THEAD'
      ? (table.tBodies[0] ?? table)
      : (row.parentElement ?? table)
    ).append(below);
  }
  const target = below.cells[Math.min(column, below.cells.length - 1)] as HTMLTableCellElement | undefined;
  if (target) {
    const caret = document.createRange();
    caret.selectNodeContents(target);
    caret.collapse(false);
    const selection = getSelection();
    selection?.removeAllRanges();
    selection?.addRange(caret);
  }
  return made;
}

/* Enter in a paragraph of a quote: what is after the caret is a paragraph of its own in the quote. In a paragraph of
   no words the quote ends there: the paragraph is taken out, with a quote that holds nothing else, and 'left' says
   that what follows is written after the block. */
export function quoteParagraph(paragraph: HTMLElement, quote: HTMLElement): 'split' | 'left' {
  const selection = getSelection();
  if (!paragraph.textContent && !paragraph.querySelector('img, .rich-keep, .rich-alt')) {
    paragraph.remove();
    if (!quote.textContent?.trim() && !quote.querySelector('img, .rich-keep, .rich-alt')) {
      quote.remove();
    }
    return 'left';
  }
  if (!selection?.rangeCount) {
    return 'split';
  }
  const range = selection.getRangeAt(0);
  range.deleteContents();
  const after = document.createRange();
  after.setStart(range.endContainer, range.endOffset);
  after.setEnd(paragraph, paragraph.childNodes.length);
  const rest = after.extractContents();
  const next = document.createElement('p');
  next.append(...(rest.textContent ? Array.from(rest.childNodes) : [document.createElement('br')]));
  paragraph.after(next);
  selection.collapse(next, 0);
  return 'split';
}

/* Enter in an item of a list that holds nothing ends the list there, as it does in any text: the item is taken out,
   with a list that holds nothing else. Answers 'next' where an item follows, which the caret is in from then on, and
   'left' where the item was the last, so that what follows is written after the block; undefined where the item
   holds something or is an item of an item, which the browser answers itself. */
export function emptyItem(item: HTMLElement): 'next' | 'left' | undefined {
  const list = item.parentElement;
  if (
    !list ||
    item.textContent?.trim() ||
    item.querySelector('img, .rich-keep, .rich-alt, ul, ol') ||
    list.parentElement?.closest('li')
  ) {
    return undefined;
  }
  const next = item.nextElementSibling;
  item.remove();
  if (next instanceof HTMLElement) {
    const place = placeOf(next, 0);
    getSelection()?.collapse(place.node, place.offset);
    return 'next';
  }
  if (!list.children.length) {
    list.remove();
  }
  return 'left';
}
