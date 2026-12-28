/* The git the program runs, in the administration portal: the Git page of its Settings (git-settings.tsx draws it),
   and the notice that says git cannot be run, with what sets it right, as IntelliJ's "Git is not installed" with
   "Download and Install" and "Configure". The path is kept in the program's settings folder (git.yaml), for every user
   of the program; in the online version nothing is run, and the page says which git answers there. */
import { h, type ComponentChild } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { GitInfo, Storage } from '../../storage';
import { reason } from '../portal/dialogs/reason';
import { closeNotice, notice, toast } from '../portal/dialogs/popups';
import { failed } from '../portal/ide/failed';
import { PAGES } from '../portal/ide/dialogs/layered/setting';
import type { OwnSettings } from '../portal/ide/window/portal';
import { openSettings } from '../portal/ide/dialogs/settings/open-settings';
import { openedProject, pageStorage } from '../portal/ide/storage';
import { GitSettings } from './git-settings.tsx';
import { GIT_PATH, saying } from './git-settings';
import { ignored } from '../../log';

/* the notice that git cannot be run, by the name git storage shows and closes it by (git-missing.ts) */
export const GIT_NOTICE = 'git-missing';

/* the words the field that searches the dialog finds this page by */
const WORDS = ['git', 'executable', 'path', 'install', 'version', 'download'];

/* what git says of the data folder, read again once another git runs */
const readAgain = (): void => void openedProject().git.load().catch(ignored('admin/git'));

/* installs git where the program can, and says how it went; the git that runs then */
async function install(): Promise<GitInfo | undefined> {
  toast('Downloading and installing git…');
  try {
    const done = await pageStorage().admin.installGit();
    toast(done.message);
    if (done.git && !done.git.problem) {
      closeNotice(GIT_NOTICE);
      readAgain();
    }
    return done.git;
  } catch (error) {
    failed(`Could not install git: ${reason(error)}`);
    return undefined;
  }
}

/* the page as it is drawn: what was read of git, what a test or an installation said, and whether one runs */
const GitPage = ({ first }: { first: GitInfo | undefined }): ComponentChild => {
  const [git, setGit] = useState<GitInfo | undefined>(first);
  const [said, setSaid] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!first) {
      void pageStorage()
        .admin.readGit()
        .then(setGit, (error: unknown) => {
          setSaid(reason(error));
        });
    }
  }, []);
  const test = async (): Promise<void> => {
    setBusy(true);
    try {
      const path = (document.getElementById(GIT_PATH) as HTMLInputElement).value.trim();
      const tested = await pageStorage().admin.testGit(path);
      setSaid(tested.problem ? tested.problem : `Git can be run: ${saying(tested)}`);
    } catch (error) {
      setSaid(reason(error));
    } finally {
      setBusy(false);
    }
  };
  const installed = async (): Promise<void> => {
    setBusy(true);
    const now = await install();
    setBusy(false);
    if (now) {
      setGit(now);
      setSaid(now.problem || `Git can be run: ${saying(now)}`);
    }
  };
  return h(GitSettings, { git, said, busy, test: () => void test(), install: () => void installed() });
};

/* the page of the Settings dialog, as the dialog is opened; OK keeps a path that was changed */
export function gitSettings(): OwnSettings {
  let first: GitInfo | undefined;
  return {
    section: {
      page: PAGES.git,
      words: WORDS,
      about:
        'The git this program runs for every user, on this computer. Leave the path empty to run the git it finds. Kept in the settings folder of the program.',
      content: h(GitPage, { first }),
    },
    accept: form => {
      const input = form.querySelector<HTMLInputElement>(`#${GIT_PATH}`);
      if (!input || input.disabled || input.value.trim() === input.defaultValue.trim()) {
        return;
      }
      pageStorage()
        .admin.setGitPath(input.value.trim())
        .then(
          git => {
            first = git;
            if (git.problem) {
              noticeAdmin(git.problem, git);
            } else {
              closeNotice(GIT_NOTICE);
              toast(`Git: ${saying(git)}`);
              readAgain();
            }
          },
          (error: unknown) => {
            failed(`The path of git was not kept: ${reason(error)}`);
          },
        );
    },
  };
}

/* the notice of the administration portal: why, and what sets it right, as IntelliJ's "Git is not installed" with
   "Download and Install" and "Configure" */
export function noticeAdmin(why: string, git?: GitInfo): void {
  const offer = (known: GitInfo | undefined): void => {
    notice(GIT_NOTICE, 'Git cannot be run', `${why}\nThe git views stay empty until git can be run.`, [
      ...(known?.installer ? [{ label: 'Download and Install', action: () => void install() }] : []),
      {
        label: 'Configure',
        action: () => {
          openSettings(PAGES.git);
        },
      },
    ]);
  };
  if (git) {
    offer(git);
  } else {
    pageStorage()
      .admin.readGit()
      .then(offer, () => {
        offer(undefined);
      });
  }
}

/* told at the start of the portal where the git of the program cannot be run */
export async function checkGit(): Promise<void> {
  try {
    const git = await pageStorage().admin.readGit();
    if (git.problem) {
      noticeAdmin(git.problem, git);
    }
  } catch (error) {
    /* a portal that cannot ask says nothing of git */ ignored('admin/git')(error);
  }
}

/* At the set-up and at the choice of a data folder, which make the data folder a git repository: where git cannot be
   run the administrator is told before a step is refused, and offered to install it with the start code of the
   step's form, since nobody is signed in yet. */
export async function checkGitBefore(
  admin: Pick<Storage['admin'], 'readGit' | 'installGit'>,
  code: () => string,
): Promise<void> {
  let git: GitInfo;
  try {
    git = await admin.readGit();
  } catch {
    return;
  }
  if (!git.problem) {
    return;
  }
  const installNow = async (): Promise<void> => {
    toast('Downloading and installing git…');
    try {
      const done = await admin.installGit(code());
      toast(done.message);
      if (done.git && !done.git.problem) {
        closeNotice(GIT_NOTICE);
      } else if (done.git) {
        void checkGitBefore(admin, code);
      }
    } catch (error) {
      failed(`Could not install git: ${reason(error)}`);
    }
  };
  notice(
    GIT_NOTICE,
    'Git cannot be run',
    `${git.problem}\nThe data folder is a git repository, so the set-up needs git.${git.installer ? ' Download and Install installs it with the start code of the form.' : ` ${git.installHint}`}`,
    git.installer ? [{ label: 'Download and Install', action: () => void installNow() }] : [],
  );
}
