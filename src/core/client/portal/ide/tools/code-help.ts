/* The help of a language in the text editor (etalii.adp spec 126, contracts/page-language.md): what the language
   service of a file says of the place of the pointer or the cursor, where the page was given the part for languages
   (ide-language) and a tool serves the file. What stands at a place shows when the pointer rests there; what can be
   written shows while a name is typed; and a name leads to where it is defined and used, with a way back. Nothing is
   asked on a key's own turn, an answer for a text that is another by then is dropped, and nothing is offered that the
   language service does not offer. */
import { shownLast } from './code-help/help-pressed';
import { cursor, editingOf, fieldOf, left, offers, under } from './code-help/show-ways';
import { openAsText } from '../open';
import { type MenuEntry, menu } from '../../dialogs/popups';
import { KEYS } from '../../keys/default-keys';
import { closeHelp } from './code-help/help-popups';
import { contextActions, describe, places, rename } from './code-help/help-asked';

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
/** Goes back to the place the last jump was made from. */
export function navigateBack(): void {
  const to = left.pop();
  if (to) {
    closeHelp();
    void openAsText(to.file, { line: to.line, column: to.column });
  }
}
export const canNavigateBack = (): boolean => left.length > 0;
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
