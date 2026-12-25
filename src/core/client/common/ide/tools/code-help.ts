/* The help of a language in the text editor (etalii.adp spec 126, contracts/page-language.md): what the language
   service of a file says of the place of the pointer or the cursor, where the page was given the part for languages
   (ide-language) and a tool serves the file. What stands at a place shows when the pointer rests there; what can be
   written shows while a name is typed; and a name leads to where it is defined and used, with a way back. Nothing is
   asked on a key's own turn, an answer for a text that is another by then is dropped, and nothing is offered that the
   language service does not offer. */
import { h, type ComponentChild } from 'preact';
import { $, $maybe, raise } from '../../dom';
import { KEYS, pressed } from '../../keys';
import { closePopup, dialog, menu, place, type MenuEntry } from '../../popups';
import { reason } from '../../reason';
import type { Item, PageCompleted, PageFix, PageLanguage, PagePlace } from '../../tool/kit';
import { failed } from '../failed';
import { languagePart } from '../given-parts';
import { pathIn } from '../model';
import { openAsText } from '../open';
import { offsetOf } from '../text-place';
import { HelpOffered, HelpPlaces, HelpSaid, RenameFiles, RenameName } from './code-help.tsx';
import { asksToComplete, columnAt, foundAt, linesIn, narrowed, onPage, placeOf, readable } from './code-marks';

/* how long the pointer rests at a place before what stands there is described */
const REST_MS = 400;

/* a text that is typed in, where it shows: its item, and the address of its file from the project's root */
interface Editing {
  readonly area: HTMLElement;
  item: Item;
  address: string;
}
const editing = new WeakMap<HTMLElement, Editing>();
/* the text that had the focus last: what the commands of the Navigate menu are about */
let last: Editing | undefined;

interface Place {
  readonly line: number;
  readonly column: number;
}
/* a place with the point of the window under it, where a popup of it opens */
interface At extends Place {
  readonly x: number;
  readonly y: number;
}

const fieldOf = (one: Editing): HTMLTextAreaElement | null =>
  one.area.querySelector<HTMLTextAreaElement>('textarea.typed');
const languageOf = (one: Editing): PageLanguage | undefined => (one.address ? languagePart() : undefined);
const offers = (one: Editing, what: string): boolean => !!languageOf(one)?.serves(one.address)?.offers.includes(what);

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
function under(field: HTMLTextAreaElement, x: number, y: number): At | undefined {
  const [size, rect, lines] = [letter(field), field.getBoundingClientRect(), linesIn(field.value)];
  const line = Math.floor((y - rect.top) / size.height) + 1;
  const page = Math.floor((x - rect.left) / size.width);
  if (line < 1 || line > lines.length || page < 0 || page >= onPage(lines[line - 1], lines[line - 1].length + 1)) {
    return undefined;
  }
  return { line, column: columnAt(lines[line - 1], page), x, y: rect.top + line * size.height };
}
/* the place of the cursor, with the point under its line */
function cursor(field: HTMLTextAreaElement): At {
  const [size, rect, at] = [letter(field), field.getBoundingClientRect(), placeOf(field.value, field.selectionStart)];
  const of = linesIn(field.value)[at.line - 1] ?? '';
  return { ...at, x: rect.left + onPage(of, at.column) * size.width, y: rect.top + at.line * size.height };
}

/* ---- the popups ---------------------------------------------------------------------------------------------------- */

/* what stands at a place, while it shows */
let said: HTMLElement | undefined;
/* a list that shows: its lines are walked with the arrows and chosen with Enter, while the field keeps the focus */
interface Listed {
  readonly popup: HTMLElement;
  readonly count: number;
  chosen: number;
  /* Tab chooses too, as in a list of what can be written */
  readonly tab: boolean;
  readonly choose: (at: number) => void;
}
let listed: Listed | undefined;
const open = (popup: HTMLElement | undefined): boolean => !!popup?.isConnected;
/* closes what the help shows, and nothing else that may be open */
function closeHelp(): void {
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

async function describe(one: Editing, at: At, asked: boolean): Promise<void> {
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

/* ---- the ways to put right what was found ---------------------------------------------------------------------------- */

/* the first way that is a fix of what was found, in a group where the first is one */
const firstFix = (ways: readonly PageFix[]): PageFix | undefined => {
  const first = ways.find(way => way.kind === 'fix');
  return first?.nested ? first.nested.find(way => !way.nested) : first;
};
/* makes the change of a way; what is refused is said in the Problems, of the item its text is of */
function applyFix(one: Editing, at: Place, way: PageFix): void {
  const { item, address } = one;
  languageOf(one)
    ?.fix(address, at.line, at.column, way.id, way.title)
    .catch((error: unknown) => {
      failed(reason(error), undefined, item);
    });
}
/* the list of the ways of a place, as the context actions of a JetBrains IDE: the fixes first, a group as a submenu */
function showWays(one: Editing, at: At, ways: readonly PageFix[]): void {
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
/* Show Context Actions: asks the ways of a place and lists them; `first` makes the change of the first fix at once */
async function contextActions(one: Editing, at: At, first = false): Promise<void> {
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
/** Whether the text that had the focus last has a language service that offers ways to put things right. */
export const canFix = (): boolean => {
  const one = shownLast();
  return !!one && offers(one, 'fix');
};
/** Show Context Actions: of the place of the cursor of the text that had the focus. */
export function contextActionsAtCursor(): void {
  const one = shownLast();
  const field = one && fieldOf(one);
  if (one && field) {
    void contextActions(one, cursor(field));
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
  const items = narrowed(answer.items, text.slice(Math.min(offsetOf(text, answer.items[0].from), offset), offset));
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
      put(field, items[index]);
    },
    () => h(HelpOffered, { items, chosen: 0, more: answer.more, choose: index => listed?.choose(index) }),
  );
}

/* ---- where a name is defined and used ----------------------------------------------------------------------------- */

/* the places that were left for another, the last one first to go back to */
const left: PagePlace[] = [];
const MOST_LEFT = 50;

function go(from: Editing, to: PagePlace): void {
  const field = fieldOf(from);
  if (field) {
    left.push({ file: from.address, ...placeOf(field.value, field.selectionStart) });
    left.splice(0, left.length - MOST_LEFT);
  }
  void openAsText(to.file, { line: to.line, column: to.column });
}
/** Goes back to the place the last jump was made from. */
export function navigateBack(): void {
  const to = left.pop();
  if (to) {
    closeHelp();
    void openAsText(to.file, { line: to.line, column: to.column });
  }
}
export const canNavigateBack = (): boolean => left.length > 0;

async function places(one: Editing, at: At, what: 'definition' | 'uses'): Promise<void> {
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
    go(one, found[0]);
    return;
  }
  const title = what === 'definition' ? 'Definitions' : `Usages (${found.length})`;
  list(
    at,
    false,
    found.length,
    index => {
      go(one, found[index]);
    },
    () => h(HelpPlaces, { title, places: found, chosen: 0, open: index => listed?.choose(index) }),
  );
}

/* ---- another name for a name, everywhere --------------------------------------------------------------------------- */

/* the name at a place of a text: the letters, digits, _ and $ around it */
function nameAt(text: string, at: Place): string {
  const line = linesIn(text)[at.line - 1] ?? '';
  const part = /[\p{L}\p{N}_$]/u;
  let [from, to] = [at.column - 1, at.column - 1];
  while (from > 0 && part.test(line[from - 1])) {
    from--;
  }
  while (to < line.length && part.test(line[to])) {
    to++;
  }
  return line.slice(from, to);
}
/* Asks the new name beside the old one, shows the files that change, and changes them once that is confirmed: nothing
   changes before, and what is refused is said with its reason (FR-017). */
function rename(one: Editing, at: At): void {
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
/** Whether the name at the cursor of the text that had the focus last can be given another name everywhere. */
export const canRename = (): boolean => {
  const one = shownLast();
  return !!one && offers(one, 'rename');
};
/** Rename in Code: of the name at the cursor of the text that had the focus. */
export function renameAtCursor(): void {
  const one = shownLast();
  const field = one && fieldOf(one);
  if (one && field) {
    rename(one, cursor(field));
  }
}

/* the text the commands are about, where it still shows, and whether its language offers something */
const shownLast = (): Editing | undefined => (last?.area.isConnected && fieldOf(last) ? last : undefined);
/** Whether the text that had the focus last has a language service that offers something: 'definition' or 'uses'. */
export const canNavigate = (what: 'definition' | 'uses'): boolean => {
  const one = shownLast();
  return !!one && offers(one, what);
};
/** Go to Definition and Find Usages of the Navigate menu: of the name at the cursor of the text that had the focus. */
export function navigate(what: 'definition' | 'uses'): void {
  const one = shownLast();
  const field = one && fieldOf(one);
  if (one && field) {
    /* the field has the keys of the list that may show */
    field.focus();
    void places(one, cursor(field), what);
  }
}

/* ---- the editor ---------------------------------------------------------------------------------------------------- */

const editingOf = (within: Element): Editing | undefined => {
  for (let at: Element | null = within; at; at = at.parentElement) {
    const one = at instanceof HTMLElement ? editing.get(at) : undefined;
    if (one) {
      return one;
    }
  }
  return undefined;
};

/* What a right click in the field a text is typed in offers, where its language offers something: or the field's own
   menu shows, as before. */
export function helpMenu(event: MouseEvent): void {
  const field = event.target instanceof HTMLTextAreaElement ? event.target : null;
  const one = field && editingOf(field);
  if (!field || !one || !['describe', 'definition', 'uses', 'rename', 'fix'].some(what => offers(one, what))) {
    return;
  }
  event.preventDefault();
  closeHelp();
  const at = under(field, event.clientX, event.clientY) ?? cursor(field);
  const edit = (command: string) => (): void => {
    field.focus();
    document.execCommand(command);
  };
  const entries: MenuEntry[] = [
    /* first, as in the menu of a JetBrains IDE */
    offers(one, 'fix')
      ? {
          label: 'Show Context Actions',
          shortcut: KEYS.contextActions,
          icon: 'bulb',
          action: () => void contextActions(one, at),
        }
      : null,
    offers(one, 'fix') ? '-' : null,
    {
      label: 'Go to Definition',
      shortcut: KEYS.definition,
      disabled: !offers(one, 'definition'),
      action: () => void places(one, at, 'definition'),
    },
    {
      label: 'Find Usages',
      shortcut: KEYS.usages,
      disabled: !offers(one, 'uses'),
      action: () => void places(one, at, 'uses'),
    },
    {
      label: 'Show Description',
      shortcut: KEYS.describe,
      action: () => void describe(one, at, true),
    },
    {
      label: 'Rename in Code',
      shortcut: KEYS.renameName,
      disabled: !offers(one, 'rename'),
      action: () => {
        rename(one, at);
      },
    },
    '-',
    { label: 'Cut', shortcut: KEYS.cut, icon: 'cut', action: edit('cut') },
    { label: 'Copy', shortcut: KEYS.copy, icon: 'copy', action: edit('copy') },
    {
      label: 'Paste',
      shortcut: KEYS.paste,
      icon: 'paste',
      action: () => {
        void navigator.clipboard.readText().then(
          text => {
            field.focus();
            document.execCommand('insertText', false, text);
          },
          () => undefined,
        );
      },
    },
    { label: 'Select All', shortcut: KEYS.selectAll, action: edit('selectAll') },
  ];
  menu(entries, event.clientX, event.clientY);
}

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
  const one = editing.get(area);
  if (one) {
    if (one.item.id !== item.id) {
      closeHelp();
    }
    [one.item, one.address] = [item, address];
    return;
  }
  const made: Editing = { area, item, address };
  editing.set(area, made);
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
