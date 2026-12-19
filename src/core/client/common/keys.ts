/* The keys of the IDE's commands, each written once: a menu shows them beside its command, and what answers a key asks
   whether it was pressed, so a menu cannot say one key while another one works. Not every key a menu shows does
   something yet. These are the defaults: the Keymap of the Settings dialog sets others at any of its levels, which take
   their place in KEYS (applyKeymap), so every menu and every key that answers follows them. */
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
  search: 'Shift Shift',
  newItem: 'Ctrl+N',
  settings: 'Ctrl+Alt+S',
  undo: 'Ctrl+Z',
  redo: 'Ctrl+Y',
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
  /* the document area split in groups of tabs (ide/splits.ts): Split Right as VS Code has it, and a JetBrains IDE's
     Open in Right Split from the Explorer */
  splitRight: 'Ctrl+\\',
  openInRightSplit: 'Shift+Enter',
} as const;
export type Command = keyof typeof DEFAULT_KEYS;
/* the keys as they are now: the defaults, with what the Keymap sets in their place */
export const KEYS: Record<Command, string> = { ...DEFAULT_KEYS };
/* puts the keys the Keymap sets in the place of the defaults; a command it sets nothing for has its default */
export function applyKeymap(set: Partial<Record<Command, string>>): void {
  for (const command of Object.keys(DEFAULT_KEYS) as Command[]) KEYS[command] = set[command] || DEFAULT_KEYS[command];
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
  splitRight: 'Split Right',
  openInRightSplit: 'Open in Right Split',
};
/* A key press as the Keymap writes it, as Ctrl+Shift+K: the keys held down first, then the key. A press of a key that
   is held down alone, as Shift, is no key of a command. */
export function keyOf(event: KeyboardEvent): string {
  const key = event.key;
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(key)) return '';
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

/* the keys a menu names otherwise than the keyboard does */
const NAMED: Record<string, string> = {
  del: 'delete',
  up: 'arrowup',
  down: 'arrowdown',
  left: 'arrowleft',
  right: 'arrowright',
  space: ' ',
};
/* Whether a key press is that of a command: its key, with the keys it names held down. Ctrl is Command as well, as on a
   Mac, and a key held down beside the ones it names does not make it another press. */
export const pressed = (event: KeyboardEvent, keys: string): boolean => {
  const held = keys.toLowerCase().split('+');
  const key = held.pop() ?? '';
  return (
    event.key.toLowerCase() === (NAMED[key] ?? key) &&
    held.every(name =>
      name === 'ctrl'
        ? event.ctrlKey || event.metaKey
        : name === 'alt'
          ? event.altKey
          : name === 'shift' && event.shiftKey,
    )
  );
};
