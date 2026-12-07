/* What the dialogs of the administrator's actions ask (actions.ts). */
import type { VNode } from 'preact';
import { useState } from 'preact/hooks';

/* a new user: who it is, the email it signs in with, and its first password */
export const NewUser = (): VNode => (
  <>
    <label for="nu-name">Name</label>
    <input class="in" id="nu-name" autocomplete="off" />
    <label for="nu-email">Email</label>
    <input class="in" id="nu-email" type="email" autocomplete="off" />
    <label for="nu-pw">Password</label>
    <input class="in" id="nu-pw" type="password" autocomplete="new-password" />
    <p class="hint">The user signs in at the user portal with this email and password.</p>
  </>
);

/* a new password for a user, whose sign-ins end with the old one */
export const NewPassword = ({ name }: { name: string }): VNode => (
  <>
    <label for="sp-pw">New password for {name}</label>
    <input class="in" id="sp-pw" type="password" autocomplete="new-password" />
    <p class="hint">Every sign-in of {name} ends. This cannot be taken back with Undo.</p>
  </>
);

const many = (count: number, one: string, more: string): string => `${count} ${count === 1 ? one : more}`;
/* Deleting a user: who it is and what it has; its data is kept without a user unless the box is ticked, and what is
   deleted with the box ticked cannot be brought back, which is said where it is ticked. */
export const DeleteUser = ({
  name,
  email,
  workspaces,
  repositories,
}: {
  name: string;
  email: string;
  workspaces: number;
  repositories: number;
}): VNode => {
  const [withData, tick] = useState(false);
  return (
    <>
      <p id="du-who">
        {name}
        {email ? ` (${email})` : ''} has {many(workspaces, 'workspace', 'workspaces')} and{' '}
        {many(repositories, 'repository', 'repositories')}. The user can no longer sign in.
      </p>
      <label class="check">
        <input type="checkbox" id="du-data" checked={withData} onChange={event => tick(event.currentTarget.checked)} />
        Also delete the user’s workspaces and repositories
      </label>
      {withData ? (
        <p class="hint bad" id="du-says">
          The workspaces and repositories are deleted from the disk. They cannot be brought back.
        </p>
      ) : (
        <p class="hint" id="du-says">
          They are kept under “Without a user”, and Undo brings the user back.
        </p>
      )}
    </>
  );
};

/* Deleting a workspace, a repository or a user that was deleted with its data kept: what goes, and that it cannot be
   brought back. */
export const DeleteData = ({ goes }: { goes: string }): VNode => (
  <>
    <p id="dd-goes">{goes}</p>
    <p class="hint bad" id="dd-says">
      It is deleted from the disk. It cannot be brought back, and Undo does not take this back.
    </p>
  </>
);
