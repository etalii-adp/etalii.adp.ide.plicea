/* What the table of the users of a data folder looks like: a row for each, with what its file and the program say of
   it, searched by the field beside the breadcrumbs. */
import type { VNode } from 'preact';
import { useState } from 'preact/hooks';
import { stateOf as stateWord, when } from '../../admin-user/client/public';
import { Search, Side } from '../../../../core/client/common/tool/kit';
import { ico } from '../../../ide/ide-symbols/client/public';

/* a user as its row shows it; a time is as the storage has it, in UTC, and empty where there is none */
export interface UserRow {
  id: string;
  name: string;
  email: string;
  /* 'active' or 'locked'; without it the table has no column for it: users that were deleted have no state */
  state?: string;
  canSignIn: boolean;
  created: string;
  lastSignIn: string;
  workspaces: number;
  repositories: number;
}

const stateOf = (row: UserRow): string => stateWord(row.state, row.canSignIn);
const holds = (row: UserRow, sought: string): boolean =>
  !sought || [row.name, row.email, stateOf(row)].some(text => text.toLowerCase().includes(sought));

/* selected is the id of the user that is selected; pick gets the user whose row was clicked, and open the one whose
   row was clicked twice */
export const Users = ({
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
}): VNode => {
  const [sought, find] = useState('');
  const shown = rows.filter(row => holds(row, sought.trim().toLowerCase()));
  return (
    <div class="tool">
      <Side>
        <Search value={sought} find={find} label="Search the users" />
      </Side>
      <div class="scroll">
        <table class="grid au">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              {states && <th>State</th>}
              <th>Made</th>
              <th>Last sign-in</th>
              <th class="num">Workspaces</th>
              <th class="num">Repositories</th>
            </tr>
          </thead>
          <tbody>
            {shown.map(row => (
              <tr
                key={row.id}
                class={'clk' + (row.id === selected ? ' on' : '')}
                data-id={row.id}
                onClick={() => pick(row.id)}
                onDblClick={() => open(row.id)}
              >
                <td>
                  {ico('user', row.state === 'locked' ? 'c-muted' : 'c-green')}
                  {row.name}
                </td>
                <td>{row.email}</td>
                {states && (
                  <td class={row.state === 'locked' ? 'au-locked' : row.canSignIn ? 'ok' : 'wait'}>{stateOf(row)}</td>
                )}
                <td class="wait">{when(row.created)}</td>
                <td class="wait">{when(row.lastSignIn) || 'Never'}</td>
                <td class="num">{row.workspaces}</td>
                <td class="num">{row.repositories}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!shown.length && (
          <p class="au-none">{rows.length ? 'No user holds what is searched for.' : 'No users yet.'}</p>
        )}
      </div>
    </div>
  );
};
