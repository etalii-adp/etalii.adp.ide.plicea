/* What the document that shows takes of the commands for what is selected in it (spec 100, FR-042, FR-043): cutting,
   copying, pasting and duplicating it, selecting everything, where it lies among the others, and deleting it. A tool says what it
   takes when it draws its document, as it says what the Toolbox offers; until one does there is nothing, so the Edit
   menu and the keys of a tool that takes none are as they were. A command is what runs it, or the words that say why
   it cannot be run now. */
import type { MenuEntry } from '../common/popups';
import { KEYS, pressed } from './keys';

/* the commands, in the order a menu has them: what each is called and its key. Of two keys of which one is the other
   with Shift held as well, the one with Shift comes first, as that is the press the other one is too */
export const EDITS = [
  ['cut', 'Cut', KEYS.cut],
  ['copy', 'Copy', KEYS.copy],
  ['paste', 'Paste', KEYS.paste],
  ['duplicate', 'Duplicate', KEYS.duplicate],
  ['selectAll', 'Select All', KEYS.selectAll],
  ['toFront', 'Bring to Front', KEYS.toFront],
  ['forward', 'Bring Forward', KEYS.forward],
  ['toBack', 'Send to Back', KEYS.toBack],
  ['backward', 'Send Backward', KEYS.backward],
  ['remove', 'Delete', KEYS.remove],
] as const;
export type EditCommand = (typeof EDITS)[number][0];
export type Edits = Partial<Record<EditCommand, (() => void) | string>>;

/* what the document that shows takes, asked whenever a menu opens or a key is pressed, so it is what is true then */
let taken: (() => Edits) | null = null;
/* says what the document that is drawn takes from here on; nothing where it takes none */
export function takesEdits(edits: (() => Edits) | null): void {
  taken = edits;
}
export const editsNow = (): Edits => taken?.() ?? {};

/* the lines of a menu for those of some commands that are taken now, each with its key; one that cannot be run now
   says why */
export function editEntries(which: readonly EditCommand[]): MenuEntry[] {
  const now = editsNow();
  return EDITS.filter(([command]) => which.includes(command) && now[command] !== undefined).map(
    ([command, label, shortcut]) => {
      const run = now[command];
      return typeof run === 'function' ? { label, shortcut, action: run } : { label, shortcut, disabled: run };
    },
  );
}
/* A key press that is the key of a command the document takes runs it, where it can be run. Answers whether the press
   was the key of a command that is taken: the browser then does nothing of its own with it. */
export function editKey(event: KeyboardEvent): boolean {
  const now = editsNow();
  const found = EDITS.find(([command, , keys]) => now[command] !== undefined && pressed(event, keys));
  if (!found) return false;
  const run = now[found[0]];
  if (typeof run === 'function') run();
  return true;
}
