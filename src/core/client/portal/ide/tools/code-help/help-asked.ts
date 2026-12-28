/* What the help of a language is asked for at a place: describing, completing, finding, renaming and putting right. */
import {
  type Editing,
  type At,
  languageOf,
  offers,
  firstFix,
  applyFix,
  showWays,
  fieldOf,
  cursor,
  open,
  go,
  nameAt,
} from './show-ways';
import { foundAt, readable, narrowed } from '../code-marks';
import { help, otherPopup, say, closeHelp, list } from './help-popups';
import { KEYS } from '../../../keys/default-keys';
import type { PageCompleted } from '../../../tool/kit';
import { offsetOf } from '../../documents/text-place';
import { nth } from '../../../../../platform/present';
import { h } from 'preact';
import { HelpOffered, HelpPlaces, RenameName, RenameFiles } from '../code-help.tsx';
import { failed } from '../../failed';
import { reason } from '../../../dialogs/reason';
import { dialog } from '../../../dialogs/popups';
import { $, $maybe } from '../../../dom';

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
  if (one.address !== address || (!asked && help.resting?.at !== at) || otherPopup()) {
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

function put(field: HTMLTextAreaElement, item: PageCompleted['items'][number]): void {
  const [from, to] = [offsetOf(field.value, item.from), offsetOf(field.value, item.to)];
  field.focus();
  field.setSelectionRange(from, Math.max(to, field.selectionStart));
  help.putting = true;
  try {
    /* typed as a key types it, so that one Undo of the field takes it back */
    document.execCommand('insertText', false, item.insert);
  } finally {
    help.putting = false;
  }
}

/* Lists what can be written where the cursor is. */
export async function complete(one: Editing): Promise<void> {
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
    if (open(help.listed?.popup) && help.listed?.tab) {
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
    if (open(help.listed?.popup) && help.listed?.tab) {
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
    () => h(HelpOffered, { items, chosen: 0, more: answer.more, choose: index => help.listed?.choose(index) }),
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
    () => h(HelpPlaces, { title, places: found, chosen: 0, open: index => help.listed?.choose(index) }),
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
