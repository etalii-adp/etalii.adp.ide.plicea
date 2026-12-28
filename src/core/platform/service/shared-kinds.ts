/* How every kind of document the loaded tools share is shared (etalii.adp spec 102), as the loader of the tools hands
   it to the tool that collaborates (src/tools/base/collaborate): that tool reads it here and imports nothing of the
   loader, and the loader (src/core/loader/set.ts) gives it as it is loaded, before any tool is. */
import { present } from '../present';
import type { Sharing } from './sharing';

export interface SharedKinds {
  /** How each kind is shared, of the tools whose sharing is here. */
  readonly sharings: () => readonly Sharing[];
  /** The kinds whose sharing comes when a collaboration first needs it, by name. */
  readonly later: () => readonly string[];
  /** Done once that sharing is here; nothing where it is already. */
  readonly ready: () => Promise<void> | undefined;
  /** What is made of the loaded tools, made once for each set of them. */
  readonly once: <T>(make: () => T) => () => T;
}

let given: SharedKinds | undefined;
/** The loader says how the kinds of its tools are shared. */
export const giveSharedKinds = (kinds: SharedKinds): void => {
  given = kinds;
};
/** How the kinds of the loaded tools are shared. */
export const sharedKindsGiven = (): SharedKinds => present(given, 'the kinds the loaded tools share');
