/* What git storage uses of the program, through the host it is handed (src/core/platform/service/store-host.ts): the same
   names the service's own modules have, so that what git storage does reads as it did when it was part of the
   service (etalii.adp spec 113, part D). */
import type { StoreAccount } from '../../../../../core/platform/service/store-host';
import { ignored } from '../../../../../core/log';
import type { OpenedProject, StoreCall, StoreHost } from '../../../../../core/platform/service/store-host';

/* A project that is open, as one of its repositories: its own, or, where `whole` is there, that of a folder a link
   reads as it is checked out, whose git is the one a call is for. Its paths are those of the project all the same
   (src/core/git/program/within.ts). */
export type Opened = OpenedProject & { readonly whole?: OpenedProject; readonly rootId?: string };
export type {
  StoreAccount as Account,
  StoreCall as Call,
  StoreDisk as DiskProject,
  StoreHost as Workspace,
  StoreNode as Node,
} from '../../../../../core/platform/service/store-host';

/* the account a call is made for */
export const accountOf = (host: StoreHost, call: StoreCall): StoreAccount => host.accountOf(call);
/* One command on a project's files at a time: each is worked out from the files as the one before it left them. */
export function inTurn<T>(one: Opened, run: () => Promise<T>): Promise<T> {
  const opened = one.whole ?? one;
  const next = opened.turn.then(run, run);
  opened.turn = next.catch(ignored('git-storage/host'));
  return next;
}
/* carries out a command on a project's files, as the service does */
export const carryOut = (host: StoreHost, ...rest: Parameters<StoreHost['carryOut']>): Promise<unknown> =>
  host.carryOut(...rest);
export { conflictedIn } from '../../../../ide/ide-git/0.0.1/service/public';
