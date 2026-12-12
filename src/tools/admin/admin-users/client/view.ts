/* Designer: the users of a data folder as a table, with what the file of each and the program say of it (spec 101,
   FR-021). A row that is clicked is selected, so the Properties show the user; clicked twice, the user opens. */
import { h } from 'preact';
import { factsOf, factsRead } from '../../admin-user/client/public';
import { Users, type UserRow } from './view.tsx';
import { draw, type Tool } from '../../../../core/client/common/tool/kit';

export const view: Tool = (area, item, host) => {
  const rows = (item.children ?? []).map((user): UserRow => {
    const facts = factsOf(host, user);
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
  const of = (id: string, then: (item: NonNullable<ReturnType<typeof host.hierarchy.byId>>) => void): void => {
    const user = host.hierarchy.byId(id);
    if (user) then(user);
  };
  draw(
    area,
    h(Users, {
      key: item.id,
      rows,
      selected: host.hierarchy.selected().id,
      /* the users that were deleted have no account, and so no state */
      states: !factsRead(host) || !rows.length || rows.some(row => row.state),
      pick: id =>
        of(id, user => {
          host.hierarchy.pick(user);
          host.shell.redraw();
        }),
      open: id => of(id, host.shell.openDoc),
    }),
  );
};
