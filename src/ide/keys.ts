/* The keys of the IDE's commands, each written once: a menu shows them beside its command, and what answers a key asks
   whether it was pressed, so a menu cannot say one key while another one works. Not every key a menu shows does
   something yet. */
export const KEYS = {
  open: 'Enter',
  flip: 'Alt+C',
  rename: 'F2',
  move: 'F6',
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
} as const;

/* the keys a menu names otherwise than the keyboard does */
const NAMED: Record<string, string> = { del: 'delete', up: 'arrowup', down: 'arrowdown' };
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
