/* The projects that are open in the program: each is read from its folder when somebody of whose list it is asks for it
   first, and from then on what changes in its folder is told to the connections that have it open, each what is in
   the levels it holds open (research R5, R11). */
import type { Opened } from './faces';
import type { DiskProject } from '../project';
import type { Call } from '../../common/core';
import { ignored } from '../../../log';
import type { ItemInit } from '../nodes';
import type { Connection } from '../../common/open-levels';

export type { Opened };

/* the repositories the links of a project read, as far as git says something of them */
export const linkedOf = (disk: DiskProject): string =>
  JSON.stringify(
    [...disk.linkedRoots(), ...disk.ownRoots()].map(({ link, followed }) => [
      link.id,
      link.found.name,
      followed.ref,
      followed.commit,
      followed.heads,
      followed.folder,
    ]),
  );

/* what is told that no call caused: a change somebody made in the folder */
export const NOBODY: Call = { id: '', user: '' };
/* A change the watching saw is read once the command that is being carried out is done. A command writes several
   files one after the other (a rename moves a folder and writes two .adp files), and the watching names the first of
   them while the others are still to come: read then, the project is half of the change, told as a change of somebody
   else, and the rest of it is told once more right after. Waiting for the command's turn, it is read as the command
   left it, which the command has told already. */
export function afterTurn(opened: Opened, run: () => Promise<void>): Promise<void> {
  const next = opened.turn.then(run, run);
  opened.turn = next.catch(ignored('workspace/stores/opened'));
  return next;
}

/* an item as a connection is sent it: with the ids of its children where it holds the item's level open */
export const sent = (projectId: string, item: ItemInit, connection: Connection | undefined): ItemInit =>
  connection?.holds(projectId, item.id ?? '') ? item : { ...item, children: [] };
