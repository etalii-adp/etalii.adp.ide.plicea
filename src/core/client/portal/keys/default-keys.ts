/* The commands of Plicea and the keys they have by default. */
import { nonEmpty } from '../../../platform/present';
import { namesIn } from '../../../platform/fields';

export const DEFAULT_KEYS = {
  open: 'Enter',
  flip: 'Alt+C',
  rename: 'F2',
  move: 'F6',
  moveUp: 'Alt+Shift+Up',
  moveDown: 'Alt+Shift+Down',
  remove: 'Del',
  properties: 'Alt+Enter',
  find: 'Ctrl+Shift+F',
  /* the box that finds words in the document that shows, where its tool has one */
  findInDocument: 'Ctrl+F',
  search: 'Shift Shift',
  newItem: 'Ctrl+N',
  settings: 'Ctrl+Alt+S',
  undo: 'Ctrl+Z',
  redo: 'Ctrl+Y, Ctrl+Shift+Z',
  fullScreen: 'F11',
  commit: 'Ctrl+K',
  push: 'Ctrl+Shift+K',
  update: 'Ctrl+T',
  rollback: 'Ctrl+Alt+Z',
  moveToChangelist: 'Alt+Shift+M',
  addToVcs: 'Ctrl+Alt+A',
  shelveSilently: 'Ctrl+Shift+H',
  unshelve: 'Ctrl+Shift+U',
  unshelveSilently: 'Ctrl+Alt+U',
  source: 'F4',
  diff: 'Ctrl+D',
  /* the commands of the Edit menu for what is selected in the document that shows, where it takes them (edits.ts) */
  cut: 'Ctrl+X',
  copy: 'Ctrl+C',
  paste: 'Ctrl+V',
  duplicate: 'Ctrl+D',
  selectAll: 'Ctrl+A',
  toFront: 'Ctrl+Shift+Up',
  forward: 'Ctrl+Up',
  backward: 'Ctrl+Down',
  toBack: 'Ctrl+Shift+Down',
  /* the commands of what is selected on a canvas, the same in every tool that has them: adding under it or beside it,
     folding it, moving it among the others, and changing its value by a step */
  addChild: 'Tab, Insert',
  addSibling: 'Enter',
  /* an entry added under the one that is selected or typed in, as in a list whose entries are texts */
  addEntry: 'Ctrl+Enter',
  fold: 'Space',
  moveLeft: 'Alt+Shift+Left',
  moveRight: 'Alt+Shift+Right',
  increase: '+, =',
  decrease: '-',
  stepUp: 'Up',
  stepDown: 'Down',
  stepUpFar: 'Ctrl+Up',
  stepDownFar: 'Ctrl+Down',
  /* the context menu of what has the focus, where it opens beside it */
  contextMenu: 'Shift+F10, ContextMenu',
  /* the document area split in groups of tabs (ide/documents/splits.ts): Split Right as VS Code has it, and a JetBrains IDE's
     Open in Right Split from the Explorer */
  splitRight: 'Ctrl+\\',
  openInRightSplit: 'Shift+Enter',
  /* the Switcher (ide/documents/switcher.ts), backwards with Shift: a browser keeps Ctrl+Tab to itself unless the page
     is in full screen, so its window has a second key */
  switcher: 'Ctrl+Tab, Alt+Q',
  /* the commands of the cells of a notebook (etalii.adp spec 123, FR-028), as Jupyter has them while cells are chosen
     rather than typed in; two presses written with a space between ("D D") are the same key twice in a row */
  cellAbove: 'A',
  cellBelow: 'B',
  deleteCells: 'D D',
  undeleteCells: 'Z',
  toCode: 'Y',
  toMarkdown: 'M',
  toRaw: 'R',
  nextCell: 'J',
  previousCell: 'K',
  extendUp: 'Shift+Up',
  extendDown: 'Shift+Down',
  cutCells: 'X',
  copyCells: 'C',
  pasteCells: 'V',
  mergeCells: 'Shift+M',
  splitCell: 'Ctrl+Shift+-, Ctrl+Shift+_',
  editCell: 'Enter',
  leaveCell: 'Escape',
  /* running cells, as Jupyter has it: in a cell typed in and in cells chosen alike, and the kernel's I I and 0 0 */
  runCell: 'Ctrl+Enter',
  runAndNext: 'Shift+Enter',
  runAndInsert: 'Alt+Enter',
  interruptKernel: 'I I',
  restartKernel: '0 0',
  /* the help of a language in the text editor (etalii.adp spec 126, contracts/page-language.md), as a JetBrains IDE
     has it: what can be written at the cursor, what stands there, where it is defined and used, another name for it everywhere, and the way back */
  complete: 'Ctrl+Space',
  describe: 'Ctrl+Q',
  definition: 'Ctrl+B',
  usages: 'Alt+F7',
  renameName: 'Shift+F6',
  navigateBack: 'Ctrl+Alt+Left',
  /* the ways to put right what stands at the cursor, as a JetBrains IDE lists them, and the first of them at once */
  contextActions: 'Alt+Enter',
  firstFix: 'Alt+Shift+Enter',
} as const;
export type Command = keyof typeof DEFAULT_KEYS;
/* the keys as they are now: the defaults, with what the Keymap sets in their place */
export const KEYS: Record<Command, string> = { ...DEFAULT_KEYS };
/* puts the keys the Keymap sets in the place of the defaults; a command it sets nothing for has its default */
export function applyKeymap(set: Partial<Record<Command, string>>): void {
  for (const command of namesIn(DEFAULT_KEYS)) {
    KEYS[command] = nonEmpty(set[command]) ?? DEFAULT_KEYS[command];
  }
}
/* what each command is called in the Keymap, in the order it lists them */
export const COMMAND_NAMES: Record<Command, string> = {
  open: 'Open',
  flip: 'Next View of the Document',
  rename: 'Rename',
  move: 'Move',
  moveUp: 'Move Up',
  moveDown: 'Move Down',
  remove: 'Delete',
  properties: 'Properties',
  find: 'Find in Files',
  findInDocument: 'Find in Document',
  search: 'Search Everywhere',
  newItem: 'New Item',
  settings: 'Settings',
  undo: 'Undo',
  redo: 'Redo',
  fullScreen: 'Full Screen',
  commit: 'Commit',
  push: 'Push',
  update: 'Update Project',
  rollback: 'Rollback',
  moveToChangelist: 'Move to Another Changelist',
  addToVcs: 'Add to VCS',
  shelveSilently: 'Shelve Silently',
  unshelve: 'Unshelve',
  unshelveSilently: 'Unshelve Silently',
  source: 'Jump to Source',
  diff: 'Show Diff',
  cut: 'Cut',
  copy: 'Copy',
  paste: 'Paste',
  duplicate: 'Duplicate',
  selectAll: 'Select All',
  toFront: 'Bring to Front',
  forward: 'Bring Forward',
  backward: 'Send Backward',
  toBack: 'Send to Back',
  addChild: 'Add Child',
  addSibling: 'Add Sibling',
  addEntry: 'Add Entry',
  fold: 'Expand or Collapse',
  moveLeft: 'Move Left',
  moveRight: 'Move Right',
  increase: 'Increase',
  decrease: 'Decrease',
  stepUp: 'Step Up',
  stepDown: 'Step Down',
  stepUpFar: 'Step Up Further',
  stepDownFar: 'Step Down Further',
  contextMenu: 'Show Context Menu',
  splitRight: 'Split Right',
  openInRightSplit: 'Open in Right Split',
  switcher: 'Switcher',
  cellAbove: 'Insert Cell Above',
  cellBelow: 'Insert Cell Below',
  deleteCells: 'Delete Cells',
  undeleteCells: 'Undo Cell Deletion',
  toCode: 'Change to Code',
  toMarkdown: 'Change to Markdown',
  toRaw: 'Change to Raw',
  nextCell: 'Next Cell',
  previousCell: 'Previous Cell',
  extendUp: 'Extend Selection Above',
  extendDown: 'Extend Selection Below',
  cutCells: 'Cut Cells',
  copyCells: 'Copy Cells',
  pasteCells: 'Paste Cells Below',
  mergeCells: 'Merge Cells',
  splitCell: 'Split Cell',
  editCell: 'Edit Cell',
  leaveCell: 'Leave Cell',
  runCell: 'Run Cell',
  runAndNext: 'Run Cell and Select Below',
  runAndInsert: 'Run Cell and Insert Below',
  interruptKernel: 'Interrupt Kernel',
  restartKernel: 'Restart Kernel',
  complete: 'Complete Code',
  describe: 'Show Description',
  definition: 'Go to Definition',
  usages: 'Find Usages',
  renameName: 'Rename in Code',
  navigateBack: 'Back',
  contextActions: 'Show Context Actions',
  firstFix: 'Apply First Fix',
};
/* A key press as the Keymap writes it, as Ctrl+Shift+K: the keys held down first, then the key. A press of a key that
   is held down alone, as Shift, is no key of a command. */
export function keyOf(event: KeyboardEvent): string {
  const key = event.key;
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(key)) {
    return '';
  }
  const named: Record<string, string> = {
    Delete: 'Del',
    ArrowUp: 'Up',
    ArrowDown: 'Down',
    ArrowLeft: 'Left',
    ArrowRight: 'Right',
    ' ': 'Space',
  };
  const main = named[key] ?? (key.length === 1 ? key.toUpperCase() : key);
  return [event.ctrlKey || event.metaKey ? 'Ctrl' : '', event.altKey ? 'Alt' : '', event.shiftKey ? 'Shift' : '', main]
    .filter(Boolean)
    .join('+');
}
