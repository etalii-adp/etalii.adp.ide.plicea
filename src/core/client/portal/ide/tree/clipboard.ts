/* Copying and pasting text outside the documents: what is selected in a tool window, such as a question or an answer of
   the Agent, and the text fields of the tool windows and dialogs, such as the field a question is typed in. The page
   keeps the browser's own keys and context menu away (browser.ts), so the IDE gives them back here: Ctrl+C, or Command
   with C on a Mac, copies what is selected, and a right click shows a menu of its own with Cut, Copy, Paste and Select
   All. A document is left to its tool, which has its own commands for what is selected in it (edits.ts). */
import { KEYS } from '../../keys/default-keys';
import { menu, type MenuEntry } from '../../dialogs/popups';
import { perhaps, present } from '../../../../platform/present';
import { ignored } from '../../../../log';

/* inputs that take no text */
const NO_TEXT = new Set(['button', 'checkbox', 'color', 'file', 'image', 'radio', 'range', 'reset', 'submit']);
type TextField = HTMLInputElement | HTMLTextAreaElement;
const textField = (target: EventTarget | null): target is TextField =>
  target instanceof HTMLTextAreaElement || (target instanceof HTMLInputElement && !NO_TEXT.has(target.type));

/* true for what lies in a document, whose tool answers the keys and the context menu itself */
const inDocument = (node: Node | null): boolean =>
  !!(node instanceof Element ? node : node?.parentElement)?.closest('#doc');

/* the text that is selected on the page outside a document and outside a text field, or '' */
export function selectedText(): string {
  const selection = getSelection();
  if (!selection || selection.isCollapsed || !selection.rangeCount) {
    return '';
  }
  if (inDocument(selection.getRangeAt(0).commonAncestorContainer)) {
    return '';
  }
  return selection.toString();
}

/* true for a key press that copies the text that is selected outside a document: the browser copies it */
export function copiesSelection(event: KeyboardEvent): boolean {
  const main = event.ctrlKey || event.metaKey;
  return main && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'c' && selectedText() !== '';
}

/* the clipboard may be refused, as a browser does where the page was not allowed to read it: nothing is copied or pasted
   then, as with the browser's own menu */
const write = (text: string): void => {
  perhaps(navigator.clipboard)?.writeText(text).catch(ignored('ide/clipboard'));
};

/* Puts text in the place of what was selected in a field, so the field's own undo takes it back and the field hears
   it as typing. */
function replace(field: TextField, text: string, start: number, end: number): void {
  field.focus();
  field.setSelectionRange(start, end);
  const done = text ? document.execCommand('insertText', false, text) : document.execCommand('delete');
  if (done) {
    return;
  }
  field.setRangeText(text, start, end, 'end');
  field.dispatchEvent(new Event('input', { bubbles: true }));
}

/* the menu of a text field: what it does with the text that was selected in it when the menu was asked for */
function fieldEntries(field: TextField): MenuEntry[] {
  const [start, end] = [field.selectionStart, field.selectionEnd];
  const known = start !== null && end !== null;
  const selected = known && start !== end && !(field instanceof HTMLInputElement && field.type === 'password');
  const writable = !field.readOnly && !field.disabled;
  const text = known ? field.value.slice(start, end) : '';
  return [
    {
      label: 'Cut',
      shortcut: KEYS.cut,
      disabled: !(selected && writable),
      action: () => {
        write(text);
        replace(field, '', present(start, 'start'), present(end, 'end'));
      },
    },
    {
      label: 'Copy',
      shortcut: KEYS.copy,
      disabled: !selected,
      action: () => {
        write(text);
      },
    },
    {
      label: 'Paste',
      shortcut: KEYS.paste,
      disabled: !(writable && known && perhaps(navigator.clipboard)?.readText),
      action: () => {
        navigator.clipboard
          .readText()
          .then(pasted => {
            replace(field, pasted, present(start, 'start'), present(end, 'end'));
          })
          .catch(ignored('ide/clipboard'));
      },
    },
    '-',
    {
      label: 'Select All',
      shortcut: KEYS.selectAll,
      disabled: !field.value,
      action: () => {
        field.focus();
        field.select();
      },
    },
  ];
}

/* Shows the IDE's menu for text where a right click asks for one outside a document: in a text field, and on text that
   is selected. A tool window that has a menu of its own for the same place shows its menu in this one's place. */
export function textMenu(event: MouseEvent): void {
  const target = event.target;
  if (!(target instanceof Node) || inDocument(target)) {
    return;
  }
  if (textField(target)) {
    menu(fieldEntries(target), event.clientX, event.clientY);
    return;
  }
  const text = selectedText();
  const selection = getSelection();
  if (!text || !selection?.getRangeAt(0).intersectsNode(target)) {
    return;
  }
  menu(
    [
      {
        label: 'Copy',
        shortcut: KEYS.copy,
        action: () => {
          write(text);
        },
      },
    ],
    event.clientX,
    event.clientY,
  );
}
