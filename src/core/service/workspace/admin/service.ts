/* The storage of the administration portal (spec 101, research R1, R4): an object of its own that answers the calls
   of the contract for the pages under admin/. The administrator signs in through Identity, answered from accounts
   that hold the administrator alone, so a sign-in of the user portal is nothing here and the other way around. Admin
   answers how far the program is set up, and sets it up. */
import { Admin, AdminState } from '../../../storage/gen/adp/storage/v1/admin_pb';
import { Identity } from '../../../storage/gen/adp/storage/v1/identity_pb';
import { Refused, methodName } from '../../../storage/backend';
import type { Call, Server } from '../../common/core';
import type { SetUp } from './setup';
import type { Sizes } from './sizes';

/* the calls a connection is answered before the administrator signed in over it */
export const WITHOUT_SIGN_IN: ReadonlySet<string> = new Set(
  [
    Admin.method.read,
    Admin.method.setUp,
    Identity.method.read,
    Identity.method.signIn,
    Identity.method.resetPassword,
    /* what the set-up of a computer without git needs: whether git can be run, and installing it with the start code */
    Admin.method.readGit,
    Admin.method.installGit,
  ].map(methodName),
);

export const STATES = { 'set-up': AdminState.SET_UP, folder: AdminState.FOLDER, ready: AdminState.READY } as const;

export interface AdminPortal {
  server: Server;
  setUp: SetUp;
  /* the sizes that were counted since the program started */
  sizes: Sizes;
  /* stops watching the data folder, when the program stops */
  close: () => void;
}

/* the call of a read that nobody asked for, as when the data folder changed by itself */
export const NO_CALL: Call = { id: '', user: '' };

/* the id the data folder goes by as the one project of the administration portal */
export const DATA_PROJECT_ID = 'data-folder';
export const NOT_HERE = (): Refused =>
  new Refused('not-here', 'The administration portal has one project, which is its data folder.');
