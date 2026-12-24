/* What the administrator does with a user (spec 101, FR-022 to FR-026): "New User", "Lock Out", "Unlock", "Set
   Password", "End Sign-ins" and "Delete", in the menu of a user in the Explorer and in the menu "Users" of the
   title bar. What asks for something asks it in a dialog; what cannot be taken back says so before it is done. */
import { h } from 'preact';
import { $ } from '../common/dom';
import { dialog, toast, type MenuEntry } from '../common/popups';
import { byId } from '../common/ide/model';
import { openDoc } from '../common/ide/open';
import { pageChanged, settle, state } from '../common/ide/state';
import { inTurn, refused, pageStorage } from '../common/ide/storage';
import type { Item } from '../common/ide/types';
import { DeleteData, DeleteUser, NewPassword, NewUser } from './actions.tsx';

/* the system tools of the administration portal, as src/core/loader/system.ts names them */
import {
  ADMIN_USER as USER,
  ADMIN_USERS as USERS,
  ADMIN_WORKSPACE as WORKSPACE,
  ADMIN_REPOSITORY as REPOSITORY,
} from '../../loader/system';

export { USER, USERS, WORKSPACE, REPOSITORY };

/* Carries out a call of the portal in its turn among the changes of the data folder, shows what came of it, and draws
   the parts with it. The reason shows where it is refused. */
async function carry<T>(call: () => Promise<T>, said: (done: T) => string): Promise<T | undefined> {
  try {
    const done = await inTurn(call);
    await pageStorage().admin.loadUsers();
    settle();
    pageChanged();
    const words = said(done);
    if (words) {
      toast(words);
    }
    return done;
  } catch (error) {
    refused(error);
    return undefined;
  }
}
const typed = (form: HTMLElement, id: string): string => $<HTMLInputElement>(id, form).value;

/* Asks for the name, address and password of a new user, and adds the user. */
export function newUser(): void {
  dialog('New User', h(NewUser, null), 'Add User', form => {
    const name = typed(form, '#nu-name').trim();
    void carry(
      () => pageStorage().admin.addUser(name, typed(form, '#nu-email').trim(), typed(form, '#nu-pw')),
      () => `Added ${name}`,
    ).then(id => {
      const made = id && byId(id);
      if (made) {
        openDoc(made);
      }
    });
  });
}
export const lockOut = (user: Item): void =>
  void carry(
    () => pageStorage().admin.setAccount(user.id, { state: 'locked' }),
    () => `${user.name} is locked out`,
  );
export const unlock = (user: Item): void =>
  void carry(
    () => pageStorage().admin.setAccount(user.id, { state: 'active' }),
    () => `${user.name} can sign in again`,
  );
export const setEmail = (user: Item, email: string): void =>
  void carry(
    () => pageStorage().admin.setAccount(user.id, { email: email.trim() }),
    () => '',
  );
/* Asks for a new password for a user, and sets it. */
export function setPassword(user: Item): void {
  dialog('Set Password', h(NewPassword, { name: user.name }), 'Set Password', form => {
    void carry(
      () => pageStorage().admin.setUserPassword(user.id, typed(form, '#sp-pw')),
      () => `${user.name} has a new password`,
    );
  });
}
export const endSignIns = (user: Item): void =>
  void carry(
    () => pageStorage().admin.endSignIns(user.id),
    ended =>
      ended ? `Ended ${ended} sign-in${ended === 1 ? '' : 's'} of ${user.name}` : `${user.name} is not signed in`,
  );
/* Asks whether a user is to be deleted, and deletes the user. */
export function deleteUser(user: Item): void {
  const facts = pageStorage().admin.users.get(user.id);
  dialog(
    'Delete ' + user.name,
    h(DeleteUser, {
      name: user.name,
      email: facts?.email ?? '',
      workspaces: facts?.workspaces ?? 0,
      repositories: facts?.repositories ?? 0,
    }),
    'Delete',
    form => {
      const withData = $<HTMLInputElement>('#du-data', form).checked;
      void carry(
        () => pageStorage().admin.deleteUser(user.id, withData),
        () => (withData ? `Deleted ${user.name} and its data` : `Deleted ${user.name}; its data is kept`),
      );
    },
  );
}

/* a user that was deleted with its data kept: it has no account, so the program knows nothing of it as a user */
export const isFormer = (user: Item): boolean => user.kind === USER && !pageStorage().admin.users.has(user.id);
const count = (many: number, one: string, more: string): string => `${many} ${many === 1 ? one : more}`;
/* what goes with a workspace, a repository or a former user, as the dialog says it */
function goes(item: Item): string {
  const owner = item.kind === REPOSITORY ? item.parent?.parent : item.parent;
  const of = owner && owner.kind === USER ? ` of ${owner.name}` : '';
  if (item.kind === REPOSITORY) {
    return `The repository ${item.name}${of}, with everything in its folder.`;
  }
  const held = item.childCount ?? item.children?.length ?? 0;
  if (item.kind === WORKSPACE) {
    return `The workspace ${item.name}${of}, with ${count(held, 'repository', 'repositories')} and everything in them.`;
  }
  return `What was kept of ${item.name}: ${count(held, 'workspace', 'workspaces')} and every repository in them.`;
}
/* "Delete" of a workspace, a repository or a former user (FR-036): asked once more, with what goes */
export function deleteData(item: Item): void {
  dialog('Delete ' + item.name, h(DeleteData, { goes: goes(item) }), 'Delete', () => {
    void carry(
      () => pageStorage().admin.deleteData(item.id),
      () => `Deleted ${item.name}`,
    );
  });
}

/* the actions for one user, as a menu has them: a user that is locked out is unlocked, any other is locked out */
export function userEntries(user: Item): MenuEntry[] {
  if (isFormer(user)) {
    return [
      {
        label: 'Delete',
        action: () => {
          deleteData(user);
        },
      },
    ];
  }
  const locked = pageStorage().admin.users.get(user.id)?.state === 'locked';
  return [
    locked
      ? {
          label: 'Unlock',
          icon: 'user',
          action: () => {
            unlock(user);
          },
        }
      : {
          label: 'Lock Out',
          icon: 'lock',
          action: () => {
            lockOut(user);
          },
        },
    {
      label: 'Set Password',
      action: () => {
        setPassword(user);
      },
    },
    {
      label: 'End Sign-ins',
      action: () => {
        endSignIns(user);
      },
    },
    '-',
    {
      label: 'Delete',
      action: () => {
        deleteUser(user);
      },
    },
  ];
}
const NO_USER = 'Select a user first';
/* the menu "Users" of the title bar: a new user, and the actions for the user that is selected */
export function usersMenu(): MenuEntry[] {
  const user = !state.selected.pseudo && state.selected.kind === USER ? state.selected : null;
  const entries = user
    ? userEntries(user)
    : (['Lock Out', 'Set Password', 'End Sign-ins', '-', 'Delete'] as const).map((label): MenuEntry =>
        label === '-' ? '-' : { label, disabled: NO_USER },
      );
  return [{ label: 'New User', icon: 'plus', action: newUser }, '-', ...entries];
}
