/* The online version's administration portal, in its worker (etalii.adp spec 105, T028): the program's own administration
   service, with the example data folder of the clone (examples/administration) as its data folder. The data folder is
   a repository of its own, as a data folder is: at the first visit to the portal its files are copied out of the clone
   and committed there once, in a repository the visitor's changes stay in and that is never pushed. The administrator
   is made at once with a password nobody knows, and signed in for good, as the visitor of the user portal is. */
import { cp, readText, readdir, rm, statIfThere, writeTo } from '../../files';
import { StartCode, type Clock } from '../../service/workspace/accounts';
import { makeAdmin } from '../../service/workspace/admin/make-admin';
import type { AdminPortal } from '../../service/workspace/admin/service';
import { makeWorkspace } from '../../service/workspace/service';
import { SetUp } from '../../service/workspace/admin/setup';
import { commitOwn, init } from '../../git/program/repository';
import { newShortGuid } from '../../storage/ids';
import { present } from '../../platform/present';
import { ignored } from '../../log';

/** What the administration portal is started with, of what the online version is started with (online.ts,
    OnlineSettings): the folder of the clone, the folder of the settings, the published commit and where it speaks. */
export interface AdministrationSettings {
  dir: string;
  settings: string;
  commit: string;
  says?: (text: string) => void;
}

/** Who the administrator of the online version is, as the example data folder names its administrator. */
export const ADMINISTRATOR = 'administrator';
/** The folder of the clone that is the example data folder. */
export const EXAMPLE_DATA = 'examples/administration';
/* the data folder's branch, as the program makes a data folder (src/core/service/workspace/admin/data-folder.ts) */
const BRANCH = 'main';

/** What the online version keeps of its administration portal, from its settings folder: all of it goes with Start Over. */
export const adminFolders = (
  settings: string,
): {
  data: string;
  program: { data: string; settings: string };
  users: { data: string; settings: string };
  session: string;
} => ({
  data: `${settings}/admin-data`,
  program: { data: `${settings}/admin`, settings: `${settings}/admin-config` },
  /* the accounts of the users the data folder names: a user portal of their own, which no page of the online version is
     served by (the visitor's user portal has no data folder) */
  users: { data: `${settings}/admin-users`, settings: `${settings}/admin-users-config` },
  session: `${settings}/admin-visitor.json`,
});

/* Starts the administration portal of the online version, with the session of the person signed in to it. */
export async function administration(
  settings: AdministrationSettings,
  userPortal: string,
): Promise<{ portal: AdminPortal; session: string }> {
  const folders = adminFolders(settings.settings);
  const clock: Clock = { now: () => Date.now(), wait: ms => new Promise(done => setTimeout(done, ms)) };
  if (!(await statIfThere(`${folders.data}/.git`))) {
    await rm(folders.data, { recursive: true, force: true });
    await cp(`${settings.dir}/${EXAMPLE_DATA}`, folders.data, { recursive: true });
    const message = `${settings.settings}/admin-first-commit.txt`;
    await writeTo(
      message,
      `The example data folder of the online version, as ${EXAMPLE_DATA} of ${settings.commit} has it\n`,
    );
    const names = (await readdir(folders.data)).filter(name => name !== '.git');
    await init(folders.data, BRANCH);
    await commitOwn(folders.data, message, ADMINISTRATOR, `${ADMINISTRATOR}@example.com`, names);
    await rm(message, { force: true });
  }
  /* Aikido takes every call named open for one that opens a file. This one makes the set-up of the system's own folders,
     and what it reads there goes through src/core/files.ts.
     nosemgrep: AIK_ts_generic_path_traversal */
  const setUp = await SetUp.open(folders.program, clock, newShortGuid, 1024);
  const users = await makeWorkspace({
    folders: folders.users,
    name: 'online',
    clock,
    data: () => setUp.data,
    passwordCost: 1024,
  });
  setUp.fill = data => present(users.users, 'users.users').takeIn(data);
  if (setUp.state === 'set-up') {
    await setUp.setUp(ADMINISTRATOR, crypto.randomUUID(), folders.data);
  } else if (setUp.state === 'folder') {
    await setUp.chooseFolder(folders.data);
  }
  const portal = makeAdmin({
    setUp,
    folders: folders.program,
    name: 'online',
    startCode: new StartCode(),
    clock,
    userPortal: () => userPortal,
    says: settings.says,
    users: () => users,
    /* the online version runs no program: its git is the browser's, which is always there, at no path that can be set */
    git: { path: '', found: 'git in the browser', version: '', problem: '' },
  });
  await present(users.users, 'users.users').sync();
  const close = portal.close;
  portal.close = () => {
    close();
    users.opened.close();
  };
  return { portal, session: await signedIn(setUp, folders.session) };
}

/* the administrator's sign-in, kept beside the settings so that a later visit is the same */
async function signedIn(setUp: SetUp, file: string): Promise<string> {
  const kept = await readText(file)
    .then(text => JSON.parse(String(text)) as { session?: string })
    .catch(ignored('worker/administration'));
  if (kept?.session && setUp.accounts.who(kept.session)) {
    return kept.session;
  }
  const session = await setUp.accounts.signIn(present(setUp.accounts.all[0], 'setUp.accounts.all[0]'), true);
  await writeTo(file, JSON.stringify({ session }) + '\n');
  return session;
}
