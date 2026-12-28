/* Where the caret of an editor is, and the fixes that are offered there. */
import type { Item, PageFix, PageLanguage, PagePlace } from '../../../tool/kit';
import { languagePart } from '../../window/given-parts';
import { columnAt, linesIn, onPage, placeOf } from '../code-marks';
import { failed } from '../../failed';
import { reason } from '../../../dialogs/reason';
import { type MenuEntry, menu } from '../../../dialogs/popups';
import { openAsText } from '../../open';
import { nth } from '../../../../../platform/present';

/* how long the pointer rests at a place before what stands there is described */
export const REST_MS = 400;

/* a text that is typed in, where it shows: its item, and the address of its file from the project's root */
export interface Editing {
  readonly area: HTMLElement;
  item: Item;
  address: string;
}
const editing = new WeakMap<HTMLElement, Editing>();
/* the editing under way in a text field */
export const editingIn = (element: HTMLElement): Editing | undefined => editing.get(element);
/* keeps the editing under way in a text field */
export const editsIn = (element: HTMLElement, value: Editing): void => void editing.set(element, value);

interface Place {
  readonly line: number;
  readonly column: number;
}
/* a place with the point of the window under it, where a popup of it opens */
export interface At extends Place {
  readonly x: number;
  readonly y: number;
}

export const fieldOf = (one: Editing): HTMLTextAreaElement | null =>
  one.area.querySelector<HTMLTextAreaElement>('textarea.typed');
export const languageOf = (one: Editing): PageLanguage | undefined => (one.address ? languagePart() : undefined);
export const offers = (one: Editing, what: string): boolean =>
  !!languageOf(one)?.serves(one.address)?.offers.includes(what);

/* how large a letter of a field is on the page: every letter of it is as wide, as the field is of one width of letter */
function letter(field: HTMLElement): { width: number; height: number } {
  const probe = document.createElement('span');
  probe.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;font:inherit';
  probe.textContent = '0'.repeat(100);
  field.parentElement?.append(probe);
  const width = probe.getBoundingClientRect().width / 100;
  probe.remove();
  return { width: width || 7.5, height: Number.parseFloat(getComputedStyle(field).lineHeight) || 20 };
}
/* the place of a text under a point of the window, or nothing where no line is there */
export function under(field: HTMLTextAreaElement, x: number, y: number): At | undefined {
  const [size, rect, lines] = [letter(field), field.getBoundingClientRect(), linesIn(field.value)];
  const line = Math.floor((y - rect.top) / size.height) + 1;
  const page = Math.floor((x - rect.left) / size.width);
  if (
    line < 1 ||
    line > lines.length ||
    page < 0 ||
    page >= onPage(nth(lines, line - 1), nth(lines, line - 1).length + 1)
  ) {
    return undefined;
  }
  return { line, column: columnAt(nth(lines, line - 1), page), x, y: rect.top + line * size.height };
}
/* the place of the cursor, with the point under its line */
export function cursor(field: HTMLTextAreaElement): At {
  const [size, rect, at] = [letter(field), field.getBoundingClientRect(), placeOf(field.value, field.selectionStart)];
  const of = linesIn(field.value)[at.line - 1] ?? '';
  return { ...at, x: rect.left + onPage(of, at.column) * size.width, y: rect.top + at.line * size.height };
}
/* a list that shows: its lines are walked with the arrows and chosen with Enter, while the field keeps the focus */
export interface Listed {
  readonly popup: HTMLElement;
  readonly count: number;
  chosen: number;
  /* Tab chooses too, as in a list of what can be written */
  readonly tab: boolean;
  readonly choose: (at: number) => void;
}
export const open = (popup: HTMLElement | undefined): boolean => !!popup?.isConnected;

/* ---- the ways to put right what was found ---------------------------------------------------------------------------- */

/* the first way that is a fix of what was found, in a group where the first is one */
export const firstFix = (ways: readonly PageFix[]): PageFix | undefined => {
  const first = ways.find(way => way.kind === 'fix');
  return first?.nested ? first.nested.find(way => !way.nested) : first;
};
/* makes the change of a way; what is refused is said in the Problems, of the item its text is of */
export function applyFix(one: Editing, at: Place, way: PageFix): void {
  const { item, address } = one;
  languageOf(one)
    ?.fix(address, at.line, at.column, way.id, way.title)
    .catch((error: unknown) => {
      failed(reason(error), undefined, item);
    });
}
/* the list of the ways of a place, as the context actions of a JetBrains IDE: the fixes first, a group as a submenu */
export function showWays(one: Editing, at: At, ways: readonly PageFix[]): void {
  const entry = (way: PageFix): MenuEntry => ({
    label: way.title,
    icon: way.kind === 'fix' ? 'bulb' : 'pencil',
    ...(way.nested
      ? { submenu: way.nested.map(entry) }
      : {
          action: () => {
            applyFix(one, at, way);
          },
        }),
  });
  const [fixes, changes] = [ways.filter(way => way.kind === 'fix'), ways.filter(way => way.kind !== 'fix')];
  menu([...fixes.map(entry), fixes.length && changes.length ? '-' : null, ...changes.map(entry)], at.x, at.y + 2);
}

/* ---- where a name is defined and used ----------------------------------------------------------------------------- */

/* the places that were left for another, the last one first to go back to */
export const left: PagePlace[] = [];
const MOST_LEFT = 50;

/* Goes to a place in a file. */
export function go(from: Editing, to: PagePlace): void {
  const field = fieldOf(from);
  if (field) {
    left.push({ file: from.address, ...placeOf(field.value, field.selectionStart) });
    left.splice(0, left.length - MOST_LEFT);
  }
  void openAsText(to.file, { line: to.line, column: to.column });
}

/* ---- another name for a name, everywhere --------------------------------------------------------------------------- */

/* the name at a place of a text: the letters, digits, _ and $ around it */
export function nameAt(text: string, at: Place): string {
  const line = linesIn(text)[at.line - 1] ?? '';
  const part = /[\p{L}\p{N}_$]/u;
  let [from, to] = [at.column - 1, at.column - 1];
  while (from > 0 && part.test(nth(line, from - 1))) {
    from--;
  }
  while (to < line.length && part.test(nth(line, to))) {
    to++;
  }
  return line.slice(from, to);
}

/* ---- the editor ---------------------------------------------------------------------------------------------------- */

export const editingOf = (within: Element): Editing | undefined => {
  for (let at: Element | null = within; at; at = at.parentElement) {
    const one = at instanceof HTMLElement ? editing.get(at) : undefined;
    if (one) {
      return one;
    }
  }
  return undefined;
};
