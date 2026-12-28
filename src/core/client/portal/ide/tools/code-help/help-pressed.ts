/* The help of a language while typing: completing, describing, renaming and its keys. */
import {
  type At,
  type Editing,
  type Listed,
  REST_MS,
  applyFix,
  cursor,
  editingIn,
  editingOf,
  editsIn,
  fieldOf,
  firstFix,
  go,
  languageOf,
  nameAt,
  offers,
  open,
  showWays,
  under,
} from './show-ways';
import { closePopup, dialog, place } from '../../../dialogs/popups';
import { HelpOffered, HelpPlaces, HelpSaid, RenameFiles, RenameName } from '../code-help.tsx';
import { $, $maybe, raise } from '../../../dom';
import { type ComponentChild, h } from 'preact';
import { asksToComplete, foundAt, narrowed, readable } from '../code-marks';
import { KEYS } from '../../../keys/default-keys';
import type { Item, PageCompleted } from '../../../tool/kit';
import { offsetOf } from '../../documents/text-place';
import { failed } from '../../failed';
import { reason } from '../../../dialogs/reason';
import { pressed } from '../../../keys';
import { pathIn } from '../../model';
import { nth } from '../../../../../platform/present';

/* the text that had the focus last: what the commands of the Navigate menu are about */
let last: Editing | undefined;

/* ---- the popups ---------------------------------------------------------------------------------------------------- */

/* what stands at a place, while it shows */
let said: HTMLElement | undefined;
let listed: Listed | undefined;
/* closes what the help shows, and nothing else that may be open */
export function closeHelp(): void {
  if (open(said) || open(listed?.popup)) {
    closePopup();
  }
  said = listed = undefined;
}
/* whether another popup than the help's own is open: a menu, which the help does not close */
const otherPopup = (): boolean =>
  [...document.querySelectorAll('body > .menu')].some(one => one !== said && one !== listed?.popup);

function say(
  at: At,
  found: Parameters<typeof HelpSaid>[0]['found'],
  text: string,
  ways: Pick<Parameters<typeof HelpSaid>[0], 'fix' | 'more'> = {},
): void {
  closeHelp();
  if (!found.length && !text) {
    return;
  }
  closePopup();
  said = raise(h(HelpSaid, { found, text, ...ways }));
  place(said, at.x, at.y + 2);
}
function list(at: At, tab: boolean, count: number, choose: (index: number) => void, drawn: () => ComponentChild): void {
  closeHelp();
  closePopup();
  const popup = raise(drawn());
  place(popup, at.x, at.y + 2);
  listed = {
    popup,
    count,
    chosen: 0,
    tab,
    choose: index => {
      closeHelp();
      choose(index);
    },
  };
}
function walk(by: number): void {
  if (!listed) {
    return;
  }
  listed.chosen = (listed.chosen + by + listed.count) % listed.count;
  listed.popup.querySelectorAll<HTMLElement>('[data-at]').forEach((line, index) => {
    const on = index === listed?.chosen;
    line.classList.toggle('on', on);
    line.setAttribute('aria-selected', String(on));
    if (on) {
      line.scrollIntoView({ block: 'nearest' });
    }
  });
}

/* ---- what stands at a place ------------------------------------------------------------------------------------------ */

/* the place the pointer rests at, and what waits for it to have rested */
let resting:
  { readonly field: HTMLTextAreaElement; readonly at: At; timer?: ReturnType<typeof setTimeout> } | undefined;

/* Shows what a word is. */
export async function describe(one: Editing, at: At, asked: boolean): Promise<void> {
  const language = languageOf(one);
  if (!language) {
    return;
  }
  const found = foundAt(language.marks(one.address), at.line, at.column);
  const address = one.address;
  /* the ways to put right what was found here are asked beside what stands here */
  const [answer, ways] = await Promise.all([
    offers(one, 'describe') ? language.describe(address, at.line, at.column) : undefined,
    found.length && offers(one, 'fix') ? language.fixes(address, at.line, at.column).catch(() => []) : [],
  ]);
  /* the pointer went elsewhere, or the text is of another file by now */
  if (one.address !== address || (!asked && resting?.at !== at) || otherPopup()) {
    return;
  }
  const first = firstFix(ways);
  say(at, found, readable(answer?.text ?? '') || (asked && !found.length ? 'Nothing is known of this place.' : ''), {
    ...(first
      ? {
          fix: {
            title: first.title,
            key: KEYS.firstFix,
            apply: () => {
              closeHelp();
              applyFix(one, at, first);
            },
          },
        }
      : {}),
    ...(ways.length
      ? {
          more: {
            key: KEYS.contextActions,
            show: () => {
              closeHelp();
              showWays(one, at, ways);
            },
          },
        }
      : {}),
  });
}

function moved(event: MouseEvent): void {
  const field = event.target instanceof HTMLTextAreaElement ? event.target : null;
  const one = field && editingOf(field);
  const at = field && one && !event.buttons ? under(field, event.clientX, event.clientY) : undefined;
  if (resting && at && resting.field === field && resting.at.line === at.line && resting.at.column === at.column) {
    return;
  }
  clearTimeout(resting?.timer);
  resting = undefined;
  if (open(said)) {
    closeHelp();
  }
  if (!field || !one || !at || open(listed?.popup) || otherPopup()) {
    return;
  }
  const now = { field, at, timer: setTimeout(() => void describe(one, at, false), REST_MS) };
  resting = now;
}
/* Show Context Actions: asks the ways of a place and lists them; `first` makes the change of the first fix at once */
export async function contextActions(one: Editing, at: At, first = false): Promise<void> {
  const language = languageOf(one);
  if (!language || !offers(one, 'fix')) {
    return;
  }
  const address = one.address;
  const ways = await language.fixes(address, at.line, at.column).catch(() => []);
  if (one.address !== address || !one.area.isConnected) {
    return;
  }
  const fix = first ? firstFix(ways) : undefined;
  if (fix) {
    applyFix(one, at, fix);
  } else if (!ways.length || first) {
    say(at, [], first ? 'There is no fix here.' : 'There are no context actions here.');
  } else {
    closeHelp();
    showWays(one, at, ways);
  }
}

/* ---- what can be written ---------------------------------------------------------------------------------------------- */

/* what was typed by the help itself, which asks for nothing more */
let putting = false;

function put(field: HTMLTextAreaElement, item: PageCompleted['items'][number]): void {
  const [from, to] = [offsetOf(field.value, item.from), offsetOf(field.value, item.to)];
  field.focus();
  field.setSelectionRange(from, Math.max(to, field.selectionStart));
  putting = true;
  try {
    /* typed as a key types it, so that one Undo of the field takes it back */
    document.execCommand('insertText', false, item.insert);
  } finally {
    putting = false;
  }
}

async function complete(one: Editing): Promise<void> {
  const field = fieldOf(one);
  const language = languageOf(one);
  if (!field || !language || !offers(one, 'complete')) {
    return;
  }
  const [text, offset, at] = [field.value, field.selectionStart, cursor(field)];
  const answer = await language.complete(one.address, at.line, at.column);
  /* typed on, or gone elsewhere, since it was asked */
  if (
    !field.isConnected ||
    field.value !== text ||
    field.selectionStart !== offset ||
    document.activeElement !== field
  ) {
    return;
  }
  if (!answer?.items.length) {
    if (open(listed?.popup) && listed?.tab) {
      closeHelp();
    }
    return;
  }
  if (otherPopup()) {
    return;
  }
  /* a language service may answer everything that fits the place: what shows is what begins as was typed */
  const items = narrowed(answer.items, text.slice(Math.min(offsetOf(text, nth(answer.items, 0).from), offset), offset));
  if (!items.length) {
    if (open(listed?.popup) && listed?.tab) {
      closeHelp();
    }
    return;
  }
  list(
    at,
    true,
    items.length,
    index => {
      put(field, nth(items, index));
    },
    () => h(HelpOffered, { items, chosen: 0, more: answer.more, choose: index => listed?.choose(index) }),
  );
}

/* Shows the places a name is used at. */
export async function places(one: Editing, at: At, what: 'definition' | 'uses'): Promise<void> {
  const language = languageOf(one);
  if (!language || !offers(one, what)) {
    return;
  }
  const address = one.address;
  const found = await language[what](address, at.line, at.column);
  if (one.address !== address || !one.area.isConnected) {
    return;
  }
  if (!found.length) {
    say(at, [], what === 'definition' ? 'No definition was found here.' : 'No usages were found.');
    return;
  }
  if (what === 'definition' && found.length === 1) {
    closeHelp();
    go(one, nth(found, 0));
    return;
  }
  const title = what === 'definition' ? 'Definitions' : `Usages (${found.length})`;
  list(
    at,
    false,
    found.length,
    index => {
      go(one, nth(found, index));
    },
    () => h(HelpPlaces, { title, places: found, chosen: 0, open: index => listed?.choose(index) }),
  );
}
/* Asks the new name beside the old one, shows the files that change, and changes them once that is confirmed: nothing
   changes before, and what is refused is said with its reason (FR-017). */
export function rename(one: Editing, at: At): void {
  const language = languageOf(one);
  const field = fieldOf(one);
  const name = field ? nameAt(field.value, at) : '';
  if (!language || !field || !name || !offers(one, 'rename')) {
    return;
  }
  closeHelp();
  const address = one.address;
  /* a rename that is refused is said in the Problems, of the item its text is of */
  const { item } = one;
  const refused = (error: unknown): void => {
    failed(reason(error), undefined, item);
  };
  dialog(`Rename ${name}`, h(RenameName, { name }), 'Next', form => {
    const to = $<HTMLInputElement>('#rn-n', form).value.trim();
    if (!to || to === name) {
      return;
    }
    language.rename(address, at.line, at.column, to, false).then(would => {
      if (!would.files.length) {
        return;
      }
      dialog(
        `Rename ${name} to ${to}`,
        h(RenameFiles, { files: would.files }),
        'Rename',
        () => {
          language.rename(address, at.line, at.column, to, true).catch(refused);
        },
        'Cancel',
        undefined,
        { wide: true },
      );
    }, refused);
  });
  $maybe<HTMLInputElement>('#rn-n')?.select();
}

/* the text the commands are about, where it still shows, and whether its language offers something */
export const shownLast = (): Editing | undefined => (last?.area.isConnected && fieldOf(last) ? last : undefined);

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
  const shows = open(listed?.popup) ? listed : undefined;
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
  } else if (open(said) && !['Control', 'Shift', 'Alt', 'Meta'].includes(event.key)) {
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
  if (!field || !one || putting) {
    return;
  }
  const input = event as InputEvent;
  const shows = open(listed?.popup) && !!listed?.tab;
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
    if (!(event.relatedTarget instanceof Node) || !said?.contains(event.relatedTarget)) {
      clearTimeout(resting?.timer);
      resting = undefined;
    }
  });
  area.addEventListener('input', typed);
  area.addEventListener('click', clicked);
  area.addEventListener(
    'focusin',
    event => {
      if (event.target instanceof HTMLTextAreaElement) {
        last = made;
      }
    },
    true,
  );
  area.addEventListener('scroll', closeHelp, { capture: true, passive: true });
}
