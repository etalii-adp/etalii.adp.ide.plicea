/* Designer: the users of a data folder as a table, with what the file of each and the program say of it (spec 101,
   FR-021). A row that is clicked is selected, so the Properties show the user; clicked twice, the user opens. */
import { h } from 'preact';
import { draw } from '../../../common/dom';
import { byId, openDoc, pick, repaint, state } from '../../../common/tool/host';
import type { Tool } from '../../../common/tool/kit';
import { factsOf, factsRead } from '../admin-user/tools-facts';
import { Users, type UserRow } from './tools-view.tsx';

export const view: Tool = (area, item) => {
  const rows = (item.children ?? []).map((user): UserRow => {
    const facts = factsOf(user);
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
      states: !factsRead() || !rows.length || rows.some(row => row.state),
      pick: id =>
        of(id, user => {
          pick(user);
          repaint('editor');
        }),
      open: id => of(id, openDoc),
    }),
  );
};
