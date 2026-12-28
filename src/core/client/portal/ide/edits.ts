/* What the document that shows takes of the commands for what is selected in it (spec 100, FR-042, FR-043): cutting,
   copying, pasting and duplicating it, selecting everything, where it lies among the others, and deleting it. A tool says what it
   takes when it draws its document, as it says what the Toolbox offers; until one does there is nothing, so the Edit
   menu and the keys of a tool that takes none are as they were. A command is what runs it, or the words that say why
   it cannot be run now. */
import type { MenuEntry } from '../dialogs/popups';
import { KEYS } from '../keys/default-keys';

import { EDITS, type EditCommand, type Edits } from '../../contract/types';
export { EDITS, type EditCommand, type Edits };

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
  return EDITS.filter(([command]) => which.includes(command) && now[command] !== undefined).map(([command, label]) => {
    const run = now[command];
    const shortcut = KEYS[command];
    return typeof run === 'function' ? { label, shortcut, action: run } : { label, shortcut, disabled: run };
  });
}
