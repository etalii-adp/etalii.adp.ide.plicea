/* The Git menu of the title bar: who is signed in, and signing out. */
import { own } from '../../state';
import { show } from '../docks';
import { $ } from '../../../dom';
import { act, openedProject, pageStorage } from '../../storage';
import { sharing } from '../../sharing';
import { pagePortal } from '../portal';
import { ignored } from '../../../../../log';
import { go } from '../../../nav';
import { type MenuEntry, dialog, toast } from '../../../dialogs/popups';
import { visitsClone } from '../../../connect';
import { KEYS } from '../../../keys/default-keys';
import { gitPart } from '../given-parts';

/* what this module keeps for itself and draws from; the part that draws it reads it */
export const mine = own();

export const search = (): void => {
  show('explorer');
  $('#ex-q').focus();
};
/* what the Git commands answer shows where the branch does, the log, the title bar and the status bar, as git's
   store tells them */
const git = (command: Promise<{ message: string }>): void => {
  void act(command);
};
export const fetched = (): void => {
  git(openedProject().git.fetch());
};
export const signOut = (): void => {
  sharing().stopAll();
  /* a page with a sign-in of its own shows that one; the others go to the login page */
  if (pagePortal().signedOut) {
    return void pageStorage().identity.signOut().then(pagePortal().signedOut, pagePortal().signedOut);
  }
  /* the login page shows once the sign-in ended, so that it does not load with the old token and lead on again */
  void pageStorage()
    .identity.signOut()
    .catch(ignored('client/portal/ide/window/titlebar'))
    .finally(() => {
      go('login');
    });
};
/* "Start Over" of the online version on a clone (etalii.adp spec 105, FR-021): asks first, since what the visitor did is gone
   after it, then opens the published version afresh */
const startOver = (): void => {
  dialog(
    'Start Over',
    'Everything you changed in the online version, your commits and branches included, is removed from this browser, and the newest published version is taken again.',
    'Start Over',
    () => {
      toast('Taking the published version again…');
      void pageStorage()
        .startOver()
        .then(() => {
          location.reload();
        });
    },
  );
};
/* the online version's administration portal is signed in by the online version itself, and has nothing to sign out of (spec 105,
   FR-023); every other page of it signs out as the program's do (amendment 1, FR-036) */
export const signsOut = (): boolean => !(visitsClone() && pagePortal().single);
/* Sign Out, and Start Over in the online version on a clone (FR-021) */
export const leaving = (): MenuEntry[] => [
  ...(pageStorage().canStartOver ? [{ label: 'Start Over', action: startOver }] : []),
  ...(signsOut() ? [{ label: 'Sign Out', action: signOut }] : []),
];

/* the commands of Git that more than one menu has, each written once; a menu adds an icon where it shows one */
export const GIT = {
  update: {
    label: 'Update Project',
    get shortcut() {
      return KEYS.update;
    },
    action: () => gitPart()?.update(),
  },
  commit: {
    label: 'Commit',
    get shortcut() {
      return KEYS.commit;
    },
    action: () => gitPart()?.commit(),
  },
  push: {
    label: 'Push',
    get shortcut() {
      return KEYS.push;
    },
    action: () => gitPart()?.push(),
  },
  fetch: { label: 'Fetch', action: fetched },
} satisfies Record<string, MenuEntry>;
