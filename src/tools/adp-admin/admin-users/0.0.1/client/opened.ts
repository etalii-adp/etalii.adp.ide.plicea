import type { Dispatch, StateUpdater } from 'preact/hooks';
import { type VNode, h } from 'preact';
import { factsOf, factsRead, stateOf as stateWord } from '../../../admin-user/0.0.1/client/public';
import { draw, type Tool } from '../../../../../core/client/portal/tool/kit';
import { useState } from 'preact/hooks';

/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
export const viewWith =
  ({
    Users,
  }: {
    Users: (props: {
      rows: readonly UserRow[];
      selected: string;
      states: boolean;
      pick: (id: string) => void;
      open: (id: string) => void;
    }) => VNode;
  }): Tool =>
  (area, item, host) => {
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
      if (user) {
        then(user);
      }
    };
    draw(
      area,
      h(Users, {
        key: item.id,
        rows,
        selected: host.hierarchy.selected().id,
        /* the users that were deleted have no account, and so no state */
        states: !factsRead(host) || !rows.length || rows.some(row => row.state),
        pick: id => {
          of(id, user => {
            host.hierarchy.pick(user);
            host.shell.redraw();
          });
        },
        open: id => {
          of(id, host.shell.openDoc);
        },
      }),
    );
  };

/* a user as its row shows it; a time is as the storage has it, in UTC, and empty where there is none */
export interface UserRow {
  id: string;
  name: string;
  email: string;
  /* 'active' or 'locked'; without it the table has no column for it: users that were deleted have no state */
  state?: string | undefined;
  canSignIn: boolean;
  created: string;
  lastSignIn: string;
  workspaces: number;
  repositories: number;
}

export const stateOf = (row: UserRow): string => stateWord(row.state, row.canSignIn);

export const holds = (row: UserRow, sought: string): boolean =>
  !sought || [row.name, row.email, stateOf(row)].some(text => text.toLowerCase().includes(sought));

/* what Users shows and what its events do, worked out before it is drawn */
export function useUsers({
  rows,
  selected,
  states,
  pick,
  open,
}: {
  rows: readonly UserRow[];
  selected: string;
  states: boolean;
  pick: (id: string) => void;
  open: (id: string) => void;
}): {
  sought: string;
  find: Dispatch<StateUpdater<string>>;
  shown: UserRow[];
  rows: readonly UserRow[];
  selected: string;
  states: boolean;
  pick: (id: string) => void;
  open: (id: string) => void;
} {
  const [sought, find] = useState('');
  const shown = rows.filter(row => holds(row, sought.trim().toLowerCase()));
  return { sought, find, shown, rows, selected, states, pick, open };
}
