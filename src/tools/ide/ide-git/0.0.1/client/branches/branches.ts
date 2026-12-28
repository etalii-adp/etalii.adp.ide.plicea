/* The Branches popup of the title bar, and what its commands do: a branch made, checked out, renamed, deleted and
   restored, merged, rebased, and put beside what is checked out. */
import { h } from 'preact';
import { $ } from '../../../../../../core/client/portal/tool/kit';
import { dialog, popupAt, toast } from '../reach';
import type { MenuEntry, MenuItem } from '../../../../../../core/client/portal/tool/kit';
import type { CheckoutWay, Done, GitRef } from '../../../../../../core/client/portal/tool/kit';
import { Refused } from '../../../../../../core/storage/backend';
import { IN_THE_WAY } from '../../../../../../core/storage/changes';
import { Branches, InTheWay, NewBranchForm, RenameBranchForm, RevisionForm } from './branches.tsx';
import type { BranchGroup, BranchLine } from './branches-shared';
import { askPush, updateLinked, updateProject } from '../git';
import { offerOnBranch, showCompared, showLogOf } from '../git/render-git';
import { inFolders, sync } from './refs';
import { act, project, refused } from '../reach';
import { leading } from '../../../../../../core/platform/present';

/* carries out a command of a branch; what it changed in git's store draws the parts that show it: the log, the
   changes and the bars, and where a merge or a rebase stopped at a conflict, the Problems, the Explorer and the
   document area */
const run = (command: Promise<Done>): void => {
  void act(command);
};

/* Checks out a branch, a tag or a commit. Where local changes are in the way the storage names them, and the person
   chooses: "Smart Checkout" sets the local changes aside and puts them back, "Force Checkout" gives them up. */
export async function checkout(ref: string, how: CheckoutWay = ''): Promise<void> {
  try {
    toast((await project.git.checkout(ref, how)).message);
  } catch (error) {
    if (!(error instanceof Refused) || error.code !== IN_THE_WAY || how) {
      refused(error);
    } else {
      /* the words are a sentence, and under it a file to a line */
      const [words, ...files] = leading(error.message.split('\n'), 1);
      dialog(
        'Git Checkout Problem',
        h(InTheWay, { words, files }),
        'Smart Checkout',
        () => void checkout(ref, 'smart'),
        "Don't Checkout",
        { label: 'Force Checkout', action: () => void checkout(ref, 'force') },
      );
    }
  }
}
/* "New Branch": a branch at what is checked out, or at the branch, tag or commit that is named */
export function askNewBranch(from = ''): void {
  dialog(from ? `Create Branch from ${from}` : 'Create New Branch', h(NewBranchForm, { from }), 'Create', form => {
    run(
      project.git.createBranch(
        $<HTMLInputElement>('#nb-n', form).value,
        from,
        $<HTMLInputElement>('#nb-co', form).checked,
      ),
    );
  });
}
/* "Checkout Tag or Revision": the tags and the branches of the remotes are offered, and a hash can be typed */
function askRevision(): void {
  const names = project.git.refs
    .filter(ref => ref.kind !== 'local')
    .sort((a, b) => Number(b.kind === 'tag') - Number(a.kind === 'tag'))
    .map(ref => ref.name);
  dialog('Checkout', h(RevisionForm, { names }), 'Checkout', form => {
    const ref = $<HTMLInputElement>('#rv-n', form).value.trim();
    if (ref) {
      void checkout(ref);
    }
  });
}
function askRename(name: string): void {
  dialog(`Rename Branch ${name}`, h(RenameBranchForm, { name }), 'Rename', form => {
    const to = $<HTMLInputElement>('#rb-n', form).value.trim();
    if (to !== name) {
      run(project.git.renameBranch(name, to));
    }
  });
}
/* "Delete" deletes at once, also a branch with commits no other has; what it answers says how many those were, and
   "Restore" makes the branch again at the commit it was at */
async function remove(ref: GitRef): Promise<void> {
  try {
    const done = await project.git.deleteBranch(ref.name);
    toast(done.message, 'Restore', () => {
      run(project.git.createBranch(ref.name, done.hash));
    });
  } catch (error) {
    refused(error);
  }
}
/* Shows how the branch that is checked out and another differ. */
export async function compare(ref: string): Promise<void> {
  try {
    showCompared(ref, await project.git.compare(ref));
  } catch (error) {
    refused(error);
  }
}

/* What can be done with a branch or a tag, in a JetBrains IDE's words. The branch that is checked out is not checked
   out, merged or deleted; another one is updated and pushed once it is checked out; and a tag is checked out and
   nothing else. */
function actionsOf(ref: GitRef): MenuEntry[] {
  const git = project.git;
  const here = git.branch;
  const current = !git.detached && ref.kind === 'local' && ref.name === here;
  const local = ref.kind === 'local';
  const noBranch = git.detached ? 'No branch is checked out' : null;
  const first = current ? null : 'Check it out first';
  if (ref.kind === 'tag') {
    return [{ label: 'Checkout', action: () => void checkout(ref.name) }];
  }
  return [
    !current && { label: 'Checkout', action: () => void checkout(ref.name) },
    {
      label: `New Branch from '${ref.name}'`,
      action: () => {
        askNewBranch(ref.name);
      },
    },
    !current && '-',
    !current && { label: `Compare with '${here}'`, action: () => void compare(ref.name) },
    !current && '-',
    !current && {
      label: `Rebase '${here}' onto '${ref.name}'`,
      disabled: noBranch,
      action: () => {
        run(git.rebase(ref.name));
      },
    },
    !current && {
      label: `Merge '${ref.name}' into '${here}'`,
      disabled: noBranch,
      action: () => {
        run(git.merge(ref.name));
      },
    },
    local && '-',
    local && { label: 'Update', disabled: first, action: updateProject },
    local && {
      label: 'Push',
      disabled: first,
      action: () => {
        askPush();
      },
    },
    local && '-',
    local && {
      label: 'Rename',
      action: () => {
        askRename(ref.name);
      },
    },
    local && !current && { label: 'Delete', action: () => void remove(ref) },
  ];
}
/* The branches and tags under their headings, kept to the ones whose name holds what is searched for. A branch whose
   name has folders in it is under those folders; what is searched for shows by its whole name. */
function groupsOf(query: string): BranchGroup[] {
  const git = project.git;
  const lineOf = (group: string, ref: GitRef, depth: number, label: string): BranchLine => ({
    key: `${group}/${ref.name}`,
    label,
    depth,
    current: !git.detached && ref.kind === 'local' && ref.name === git.branch,
    icon: ref.kind === 'tag' ? 'tagi' : 'branch',
    hint: sync(ref) || undefined,
    actions: actionsOf(ref),
  });
  const shown = (refs: readonly GitRef[]): GitRef[] => refs.filter(ref => ref.name.toLowerCase().includes(query));
  const flat = (group: string, refs: readonly GitRef[]): BranchLine[] =>
    shown(refs).map(ref => lineOf(group, ref, 0, ref.name));
  const tree = (group: string, refs: readonly GitRef[]): BranchLine[] =>
    query
      ? flat(group, refs)
      : inFolders(
          group,
          refs,
          (ref, depth, label) => lineOf(group, ref, depth, label),
          (key, label, depth) => ({ key, label, depth, folder: true }),
        );
  const of = (kind: GitRef['kind']): GitRef[] => git.refs.filter(ref => ref.kind === kind);
  const recent = git.recent.flatMap(name => of('local').filter(ref => ref.name === name));
  return [
    { heading: 'Recent', lines: flat('recent', recent) },
    { heading: 'Local', lines: tree('local', of('local')) },
    { heading: 'Remote', lines: tree('remote', of('remote')) },
    { heading: 'Tags', lines: tree('tags', of('tag')) },
    /* each repository a link reads is one of its own, at the branch or the tag its link follows, or at the one that is
       checked out; one that is only read is updated and looked at, and nothing else */
    {
      heading: 'Linked repositories',
      lines: git.linked
        .filter(one => one.name.toLowerCase().includes(query))
        .map(one => ({
          key: `linked/${one.id}`,
          label: one.name,
          depth: 0,
          icon: 'link',
          hint: one.at,
          actions: [
            { label: 'Update', action: () => void updateLinked(one.id) },
            /* what is changed under the link is committed in that repository, and goes where that one goes */
            one.editable && {
              label: 'Push',
              action: () => {
                askPush(one.id);
              },
            },
            {
              label: 'Show in Log',
              action: () => {
                showLogOf(one.id);
              },
            },
          ],
        })),
    },
  ];
}

/* a branch or a tag of the Git tool window's branch tree offers what it offers in the Branches popup */
export const mountBranches = (): void => {
  offerOnBranch(actionsOf);
};

/* opens the Branches popup under the button that shows the branch, with the commands the title bar has above its own */
export function openBranches(button: HTMLElement, commands: readonly MenuItem[]): void {
  const raised = popupAt(button, choose =>
    h(Branches, {
      commands: [
        ...commands,
        {
          label: 'New Branch',
          icon: 'plus',
          action: () => {
            askNewBranch();
          },
        },
        { label: 'Checkout Tag or Revision', action: askRevision },
      ],
      groups: groupsOf,
      closed: [],
      choose,
    }),
  );
  if (raised) {
    $<HTMLInputElement>('#br-q', raised).focus();
  }
}
