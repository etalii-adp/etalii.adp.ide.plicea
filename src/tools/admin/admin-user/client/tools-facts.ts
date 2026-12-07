import { capability, host } from '../../../../client/common/tool/host';
import { type Item } from '../../../../client/common/tool/kit';

/* what this tool needs of the page besides the core of the contract (src/client/common/tool/contract.ts): the portal's
   own store of its users, repositories and their sizes */
const needs = { administration: capability('administration') } as const;

let read: Promise<void> | null = null;
/* the facts of a user; none until they were read, and none of a user that was deleted, which has no account */
export function factsOf(user: Item) {
  read ??= needs.administration.loadUsers().then(() => host.window.redraw({ sheet: true }));
  return needs.administration.users.get(user.id);
}
/* whether the facts were read: until then nothing is said of a user that is not known */
export const factsRead = (): boolean => needs.administration.users.size > 0;

/* a time in UTC as a day and a time of day, as this browser writes them; nothing where there is none */
export const when = (time: string): string =>
  time ? new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '';
/* what the state of a user is called: locked out, unable to sign in for want of a password, or active */
export const stateOf = (state: string | undefined, canSignIn: boolean): string =>
  state === 'locked' ? 'Locked out' : !state ? '' : canSignIn ? 'Active' : 'No password';
