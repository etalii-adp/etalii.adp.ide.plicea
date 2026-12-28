/* The help of a language while typing: completing, describing, renaming and its keys. */
import {
  type Editing,
  REST_MS,
  cursor,
  editingIn,
  editingOf,
  editsIn,
  fieldOf,
  offers,
  open,
  under,
} from './show-ways';
import { asksToComplete } from '../code-marks';
import { KEYS } from '../../../keys/default-keys';
import type { Item } from '../../../tool/kit';
import { pressed } from '../../../keys';
import { pathIn } from '../../model';
import { help, otherPopup, closeHelp, walk } from './help-popups';
import { describe, complete, contextActions, rename, places } from './help-asked';

function moved(event: MouseEvent): void {
  const field = event.target instanceof HTMLTextAreaElement ? event.target : null;
  const one = field && editingOf(field);
  const at = field && one && !event.buttons ? under(field, event.clientX, event.clientY) : undefined;
  if (
    help.resting &&
    at &&
    help.resting.field === field &&
    help.resting.at.line === at.line &&
    help.resting.at.column === at.column
  ) {
    return;
  }
  clearTimeout(help.resting?.timer);
  help.resting = undefined;
  if (open(help.said)) {
    closeHelp();
  }
  if (!field || !one || !at || open(help.listed?.popup) || otherPopup()) {
    return;
  }
  const now = { field, at, timer: setTimeout(() => void describe(one, at, false), REST_MS) };
  help.resting = now;
}

/* the text the commands are about, where it still shows, and whether its language offers something */
export const shownLast = (): Editing | undefined =>
  help.last?.area.isConnected && fieldOf(help.last) ? help.last : undefined;

/** A key pressed in the field a text is typed in: answers whether the help took it. */
export function helpPressed(event: KeyboardEvent): boolean {
  const field = event.target instanceof HTMLTextAreaElement ? event.target : null;
  const one = field && editingOf(field);
  if (!field || !one) {
    return false;
  }
  const take = (): true => {
    event.preventDefault();
    event.stopPropagation();
    return true;
  };
  const shows = open(help.listed?.popup) ? help.listed : undefined;
  if (shows && !event.ctrlKey && !event.metaKey && !event.altKey) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      walk(event.key === 'ArrowDown' ? 1 : -1);
      return take();
    }
    if (event.key === 'Enter' || (event.key === 'Tab' && shows.tab && !event.shiftKey)) {
      shows.choose(shows.chosen);
      return take();
    }
    if (event.key === 'Escape') {
      closeHelp();
      return take();
    }
    /* the cursor goes elsewhere: what shows was of where it stood */
    if (/^(Arrow|Home|End|Page)/.test(event.key)) {
      closeHelp();
    }
  } else if (open(help.said) && !['Control', 'Shift', 'Alt', 'Meta'].includes(event.key)) {
    closeHelp();
  }
  if (pressed(event, KEYS.complete)) {
    void complete(one);
    return take();
  }
  if (pressed(event, KEYS.firstFix) && offers(one, 'fix')) {
    void contextActions(one, cursor(field), true);
    return take();
  }
  if (pressed(event, KEYS.contextActions) && offers(one, 'fix')) {
    void contextActions(one, cursor(field));
    return take();
  }
  if (pressed(event, KEYS.renameName) && offers(one, 'rename')) {
    rename(one, cursor(field));
    return take();
  }
  if (pressed(event, KEYS.describe)) {
    void describe(one, cursor(field), true);
    return take();
  }
  return false;
}

function typed(event: Event): void {
  const field = event.target instanceof HTMLTextAreaElement ? event.target : null;
  const one = field && editingOf(field);
  if (!field || !one || help.putting) {
    return;
  }
  const input = event as InputEvent;
  const shows = open(help.listed?.popup) && !!help.listed?.tab;
  const asks =
    (input.inputType === 'insertText' && asksToComplete(input.data)) ||
    (shows && input.inputType === 'deleteContentBackward');
  if (!asks) {
    if (shows) {
      closeHelp();
    }
    return;
  }
  /* asked once the key was drawn, never on its own turn, and not where another key came first: a new line after a
     name asks for nothing */
  const [text, offset] = [field.value, field.selectionStart];
  setTimeout(() => {
    if (field.value === text && field.selectionStart === offset) {
      void complete(one);
    }
  }, 0);
}

function clicked(event: MouseEvent): void {
  const field = event.target instanceof HTMLTextAreaElement ? event.target : null;
  const one = field && editingOf(field);
  if (!field || !one || !(event.ctrlKey || event.metaKey) || event.button !== 0) {
    return;
  }
  const at = under(field, event.clientX, event.clientY);
  if (at && offers(one, 'definition')) {
    event.preventDefault();
    void places(one, at, 'definition');
  }
}

/** Makes the text that is typed in an area one the help is for, each time it is drawn: the area hears the pointer and
    what is typed once, for whatever text it shows. */
export function helpIn(area: HTMLElement, item: Item): void {
  const address = pathIn(item);
  const one = editingIn(area);
  if (one) {
    if (one.item.id !== item.id) {
      closeHelp();
    }
    [one.item, one.address] = [item, address];
    return;
  }
  const made: Editing = { area, item, address };
  editsIn(area, made);
  area.addEventListener('mousemove', moved);
  area.addEventListener('mouseleave', event => {
    /* the pointer may go to what is said of the place it rested at */
    if (!(event.relatedTarget instanceof Node) || !help.said?.contains(event.relatedTarget)) {
      clearTimeout(help.resting?.timer);
      help.resting = undefined;
    }
  });
  area.addEventListener('input', typed);
  area.addEventListener('click', clicked);
  area.addEventListener(
    'focusin',
    event => {
      if (event.target instanceof HTMLTextAreaElement) {
        help.last = made;
      }
    },
    true,
  );
  area.addEventListener('scroll', closeHelp, { capture: true, passive: true });
}
