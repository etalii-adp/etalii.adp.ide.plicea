/* What is known of a user beside its item, read once and kept as the storage tells what changed; what shows a user is
   drawn again when it is there. In words, as the table, the form and the Properties say it. */
import { repaint } from '../../../common/ide/repaint';
import { storage } from '../../../common/ide/storage';
import type { Item } from '../../../common/ide/types';

let read: Promise<void> | null = null;
/* the facts of a user; none until they were read, and none of a user that was deleted, which has no account */
export function factsOf(user: Item) {
  read ??= storage.admin.loadUsers().then(() => repaint('editor', 'properties'));
  return storage.admin.users.get(user.id);
}
/* whether the facts were read: until then nothing is said of a user that is not known */
export const factsRead = (): boolean => storage.admin.users.size > 0;

/* a time in UTC as a day and a time of day, as this browser writes them; nothing where there is none */
export const when = (time: string): string =>
  time ? new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '';
/* what the state of a user is called: locked out, unable to sign in for want of a password, or active */
export const stateOf = (state: string | undefined, canSignIn: boolean): string =>
  state === 'locked' ? 'Locked out' : !state ? '' : canSignIn ? 'Active' : 'No password';
