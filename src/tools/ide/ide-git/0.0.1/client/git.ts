/* The Git tool window: branch tree, commit graph with filters, commit details, and "Update Info" once an update
   brought something in. With it, "Update Project" and "Push Commits", wherever they are asked for. */
import {
  $,
  type GitRemote,
  type HostingServiceInfo,
  type Outgoing,
  RemoteSetup,
  type UpdateMethod,
  type Vcs,
} from '../../../../../core/client/portal/tool/kit';
import { update } from './git/render-git';
import { dialog, onAction, personal, project, refused, toast, visitsClone } from './reach';
import { h } from 'preact';
import { ResetAsk, UpdateForm } from './git.tsx';
import type { OutgoingFolder } from './git-shared';
import { folderOf, mine, nameOf } from './git/ref-rows';
import { Refused } from '../../../../../core/storage/backend';
import { PUSH_ACTION, REJECTED } from '../../../../../core/storage/changes';
import { ForceAsk, PushForm, RejectedForm } from './git/push-form.tsx';
import { services } from './branches/remotes';
import { PLICEA_REPOSITORY, hostOf } from '../../../../../core/storage/remotes';
import { DefineRemote, TokenAsk } from './branches/remotes.tsx';
import { plural, whenOf } from '../../../../../core/storage/text';
import { nth } from '../../../../../core/platform/present';

/* what "Update Project" has chosen when it opens: what was chosen the last time */
let method: UpdateMethod = 'merge';
/* "Update" of a linked repository: its remote is asked, and it is read where its branch stands now */
export const updateLinked = (root: string): Promise<boolean> => update('merge', root);
/* "Reset to the Remote Branch" asks once more, with how many commits that are */
function askReset(): void {
  const { branch, upstream, ahead } = project.git;
  /* a branch that follows none has nothing to be reset to: the storage says so */
  if (!upstream) {
    return void update('reset');
  }
  dialog('Reset to the Remote Branch', h(ResetAsk, { branch, upstream, ahead }), 'Reset', () => void update('reset'));
}
/* "Update Project": asks whether to merge or to rebase, and whether to be asked again */
export function askUpdate(): void {
  dialog(
    'Update Project',
    h(UpdateForm, { how: method }),
    'OK',
    form => {
      method = $<HTMLInputElement>('#up-rebase', form).checked ? 'rebase' : 'merge';
      if ($<HTMLInputElement>('#up-dont', form).checked) {
        personal.set({ update: method });
      }
      void update(method);
    },
    'Cancel',
    { label: 'Reset to the Remote Branch', action: askReset },
  );
}
/* "Update Project", as the key, the arrow of the window's frame and the menus ask for it: it asks every time until
   "Don't show again" was ticked, and updates as the person's settings say from then on */
export function updateProject(): void {
  const kept = personal.get().update;
  if (kept) {
    void update(kept);
  } else {
    askUpdate();
  }
}

/* the files of commits that go out, folder by folder in the order of their paths; a file that more than one of them
   changed is there once, as the newest of them left it */
function foldersOf(commits: Outgoing['commits']): OutgoingFolder[] {
  const files = new Map<string, Vcs>();
  for (const commit of commits) {
    for (const file of commit.files) {
      if (!files.has(file.path)) {
        files.set(file.path, file.vcs);
      }
    }
  }
  const folders = new Map<string, Array<{ name: string; vcs: Vcs }>>();
  for (const [path, vcs] of [...files].sort(([a], [b]) => a.localeCompare(b))) {
    /* a file of the project's root folder is under the project's name */
    const folder = folderOf(path) || project.info.name;
    folders.set(folder, [...(folders.get(folder) ?? []), { name: nameOf(path), vcs }]);
  }
  return [...folders].map(([folder, inside]) => ({ folder, files: inside }));
}
/* Sends what is not pushed, and says what came of it. A push the remote rejected because it has more is not said as
   a refusal: "Push Rejected" offers to take that in first and push again. */
async function push(
  force = false,
  define?: { name: string; address: string },
  credential?: { token: string; remember: boolean },
  root = '',
): Promise<void> {
  try {
    toast((await project.git.push(force, define, credential, root)).message);
  } catch (error) {
    /* a linked repository is updated by itself, which its menu offers */
    if (error instanceof Refused && error.code === REJECTED && !force && !root) {
      rejected(error.message);
    } else {
      refused(error);
    }
  }
  mine.changed();
}
/* takes in what the remote has, and pushes again where that went through with nothing left to conclude */
async function updateAndPush(how: 'merge' | 'rebase'): Promise<void> {
  if (!(await update(how))) {
    return;
  }
  await project.git.load();
  if (!project.git.operation) {
    await push();
  }
}
/* "Push Rejected": merge or rebase, and push again; with the choice remembered it is not asked again, until the Git
   menu says to */
function rejected(words: string): void {
  const kept = personal.get().pushRejected;
  if (kept) {
    return void updateAndPush(kept);
  }
  const go =
    (how: 'merge' | 'rebase') =>
    (form: HTMLElement): void => {
      if ($<HTMLInputElement>('#pr-remember', form).checked) {
        personal.set({ pushRejected: how });
      }
      void updateAndPush(how);
    };
  dialog('Push Rejected', h(RejectedForm, { words }), 'Merge', go('merge'), 'Cancel', {
    label: 'Rebase',
    action: go('rebase'),
  });
}
/* "Push": what would go out is read and shown before it goes. "Force Push", under the arrow of "Push", asks once
   more; it is not offered for a branch nobody writes over. */
export function askPush(root = ''): void {
  showPush(root);
}
/* root names the repository of a link that is changed here, and nothing for the project's own; wrong says why the
   remote that was defined in it is none, where it is asked again */
function showPush(root: string, setup?: RemoteSetup, name = 'origin', wrong = ''): void {
  const called = (): string => project.git.linked.find(one => one.id === root)?.name ?? project.info.name;
  const remotes = (): readonly GitRemote[] =>
    root ? (project.git.linked.find(one => one.id === root)?.remotes ?? []) : project.git.remotes;
  /* where no remote is known yet, git is read again first: one may have been added in a terminal a moment ago */
  const known = remotes().length ? Promise.resolve() : project.git.load();
  void Promise.all([
    project.git.outgoing(root),
    known.then(() => (remotes().length && !visitsClone() ? [] : services())),
  ]).then(([out, offered]) => {
    /* a repository with no remote is asked where the push goes (FR-015); what was chosen is kept where it is asked again */
    const defining = remotes().length ? null : (setup ?? new RemoteSetup(offered, called, offered[0]?.id ?? 'other'));
    const target = `${out.remote}/${out.remoteBranch}`;
    const now = new Date();
    /* the online version pushes a visitor's own repository with a token of theirs (FR-020); the examples' clone sends
         nothing, so nothing is asked of it */
    const address = remotes().find(remote => remote.name === out.remote)?.address ?? '';
    const asksToken = visitsClone() && address !== PLICEA_REPOSITORY;
    const service = (): HostingServiceInfo | undefined =>
      defining ? defining.service() : offered.find(one => hostOf(one.address) === hostOf(address));
    const credential = (form: HTMLElement): { token: string; remember: boolean } | undefined =>
      asksToken
        ? {
            token: $<HTMLInputElement>('#push-token', form).value.trim(),
            remember: $<HTMLInputElement>('#push-remember', form).checked,
          }
        : undefined;
    dialog(
      `Push Commits to ${called()}`,
      h(PushForm, {
        define: [
          defining ? h(DefineRemote, { setup: defining, name, refused: wrong }) : null,
          asksToken ? h(TokenAsk, { service: service() }) : null,
        ],
        branch: out.branch,
        remote: out.remote,
        remoteBranch: out.remoteBranch,
        isNew: out.newBranch,
        rows: out.commits.map(commit => ({
          hash: commit.hash,
          message: commit.message,
          about: `${commit.hash} · ${commit.author} · ${whenOf(commit.at, now)}`,
        })),
        filesOf: at => foldersOf(at < 0 ? out.commits : [nth(out.commits, at)]),
        count: files => plural(files, 'file'),
      }),
      'Push',
      form => {
        if (!defining) {
          return void push(false, undefined, credential(form), root);
        }
        const named = $<HTMLInputElement>('#rm-n', form).value.trim();
        const refusal = named ? defining.check() : 'A remote needs a name.';
        if (refusal) {
          showPush(root, defining, named, refusal);
          return;
        }
        void push(false, { name: named, address: defining.address() }, credential(form), root);
      },
      'Cancel',
      undefined,
      {
        wide: true,
        disabled: !out.commits.length && !out.newBranch,
        more: defining
          ? undefined
          : [
              {
                label: 'Force Push',
                why: out.protectedBranch ? `${out.remoteBranch} is protected` : undefined,
                action: form => {
                  const given = credential(form);
                  dialog(
                    'Force Push',
                    h(ForceAsk, { branch: out.branch, target }),
                    'Force Push',
                    () => void push(true, undefined, given, root),
                  );
                },
              },
            ],
      },
    );
  }, refused);
}
/* an update that is refused because the branch follows none offers the push, which shows what goes out first (part.ts
   offers it when the page starts the part) */
export const offerPush = (): void => {
  onAction(PUSH_ACTION, () => {
    askPush();
  });
};
