/* What actions.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */
import type { Dispatch, StateUpdater } from 'preact/hooks';
import { useState } from 'preact/hooks';

export const many = (count: number, one: string, more: string): string => `${count} ${count === 1 ? one : more}`;

/* what DeleteUser shows and what its events do, worked out before it is drawn */
export function useDeleteUser({
  name,
  email,
  workspaces,
  repositories,
}: {
  name: string;
  email: string;
  workspaces: number;
  repositories: number;
}): {
  withData: boolean;
  tick: Dispatch<StateUpdater<boolean>>;
  name: string;
  email: string;
  workspaces: number;
  repositories: number;
} {
  const [withData, tick] = useState(false);
  return { withData, tick, name, email, workspaces, repositories };
}
