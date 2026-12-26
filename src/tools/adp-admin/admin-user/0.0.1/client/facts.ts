import type { Item, ToolHost } from '../../../../../core/client/common/tool/kit';

let read: Promise<void> | null = null;
/* the facts of a user; none until they were read, and none of a user that was deleted, which has no account */
export function factsOf(
  host: ToolHost,
  user: Item,
):
  | {
      lastSignIn: string;
      openSignIns: number;
      workspaces: number;
      repositories: number;
      canSignIn: boolean;
      name: string;
      email: string;
      state: string;
      created: string;
      settings: Record<string, string>;
    }
  | undefined {
  read ??= host.administration.loadUsers().then(() => {
    host.shell.redraw({ sheet: true });
  });
  return host.administration.users.get(user.id);
}
/* whether the facts were read: until then nothing is said of a user that is not known */
export const factsRead = (host: ToolHost): boolean => host.administration.users.size > 0;

/* a time in UTC as a day and a time of day, as this browser writes them; nothing where there is none */
export const when = (time: string): string =>
  time ? new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '';
/* what the state of a user is called: locked out, unable to sign in for want of a password, or active */
export const stateOf = (state: string | undefined, canSignIn: boolean): string =>
  state === 'locked' ? 'Locked out' : !state ? '' : canSignIn ? 'Active' : 'No password';
