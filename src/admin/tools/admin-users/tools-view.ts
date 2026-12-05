/* Designer: the users of a data folder as a table, with what the file of each and the program say of it (spec 101,
   FR-021). A row that is clicked is selected, so the Properties show the user; clicked twice, the user opens. */
import { h } from 'preact';
import { draw } from '../../../common/dom';
import { byId } from '../../../common/ide/model';
import { openDoc, pick } from '../../../common/ide/open';
import { repaint } from '../../../common/ide/repaint';
import { state } from '../../../common/ide/state';
import { storage } from '../../../common/ide/storage';
import type { Tool } from '../../../common/ide/tools/shared';
import { Users, type UserRow } from './tools-view.tsx';

/* what is known of the users is read once, and kept as the storage tells what changed; the table is drawn again when
   it is there */
let read: Promise<void> | null = null;
const known = (): boolean => {
  read ??= storage.admin.loadUsers().then(() => repaint('editor', 'properties'));
  return storage.admin.users.size > 0;
};

export const view: Tool = (area, item) => {
  const loaded = known();
  const rows = (item.children ?? []).map((user): UserRow => {
    const facts = storage.admin.users.get(user.id);
    return {
      id: user.id,
      name: user.name,
      email: facts?.email ?? '',
      state: facts?.state,
      canSignIn: facts?.canSignIn ?? true,
      created: facts?.created ?? '',
      lastSignIn: facts?.lastSignIn ?? '',
      workspaces: facts?.workspaces ?? 0,
      repositories: facts?.repositories ?? 0,
    };
  });
  const of = (id: string, then: (item: NonNullable<ReturnType<typeof byId>>) => void): void => {
    const user = byId(id);
    if (user) then(user);
  };
  draw(
    area,
    h(Users, {
      key: item.id,
      rows,
      selected: state.selected.id,
      /* the users that were deleted have no account, and so no state */
      states: !loaded || !rows.length || rows.some(row => row.state),
      pick: id =>
        of(id, user => {
          pick(user);
          repaint('editor');
        }),
      open: id => of(id, openDoc),
    }),
  );
};
