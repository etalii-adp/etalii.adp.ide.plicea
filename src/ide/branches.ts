/* The Branches popup of the title bar, and what its commands do: a branch made, checked out, renamed, deleted and
   restored, merged, rebased, and put beside what is checked out. */
import { h } from 'preact';
import { $ } from '../common/dom';
import { dialog, popupAt, toast, type MenuEntry, type MenuItem } from '../common/popups';
import { IN_THE_WAY, Refused, type CheckoutWay, type Done, type GitRef } from '../storage';
import {
  Branches,
  InTheWay,
  NewBranchForm,
  RenameBranchForm,
  RevisionForm,
  type BranchGroup,
  type BranchLine,
} from './branches.tsx';
import { askPush, showCompared, updateProject } from './git';
import { repaint } from './repaint';
import { act, project, refused } from './storage';

/* what a branch that moved shows in: the log, the changes, the title bar and the status bar */
const moved = (): void => repaint('git', 'commit', 'title', 'status');
/* carries out a command of a branch, and shows what it answers */
const run = (command: Promise<Done>): void => {
  void act(command).then(moved);
};

/* Checks out a branch, a tag or a commit. Where local changes are in the way the storage names them, and the person
   chooses: "Smart Checkout" sets the local changes aside and puts them back, "Force Checkout" gives them up. */
export async function checkout(ref: string, how: CheckoutWay = ''): Promise<void> {
  try {
    toast((await project.git.checkout(ref, how)).message);
  } catch (error) {
    if (!(error instanceof Refused) || error.code !== IN_THE_WAY || how) refused(error);
    else {
      /* the words are a sentence, and under it a file to a line */
      const [words, ...files] = error.message.split('\n');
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
  moved();
}
/* "New Branch…": a branch at what is checked out, or at the branch, tag or commit that is named */
export function askNewBranch(from = ''): void {
  dialog(from ? `Create Branch from ${from}` : 'Create New Branch', h(NewBranchForm, { from }), 'Create', form =>
    run(
      project.git.createBranch(
        $<HTMLInputElement>('#nb-n', form).value,
        from,
        $<HTMLInputElement>('#nb-co', form).checked,
      ),
    ),
  );
}
/* "Checkout Tag or Revision…": the tags and the branches of the remotes are offered, and a hash can be typed */
function askRevision(): void {
  const names = project.git.refs
    .filter(ref => ref.kind !== 'local')
    .sort((a, b) => Number(b.kind === 'tag') - Number(a.kind === 'tag'))
    .map(ref => ref.name);
  dialog('Checkout', h(RevisionForm, { names }), 'Checkout', form => {
    const ref = $<HTMLInputElement>('#rv-n', form).value.trim();
    if (ref) void checkout(ref);
  });
}
function askRename(name: string): void {
  dialog(`Rename Branch ${name}`, h(RenameBranchForm, { name }), 'Rename', form => {
    const to = $<HTMLInputElement>('#rb-n', form).value.trim();
    if (to !== name) run(project.git.renameBranch(name, to));
  });
}
/* "Delete" deletes at once, also a branch with commits no other has; what it answers says how many those were, and
   "Restore" makes the branch again at the commit it was at */
async function remove(ref: GitRef): Promise<void> {
  try {
    const done = await project.git.deleteBranch(ref.name);
    toast(done.message, 'Restore', () => run(project.git.createBranch(ref.name, done.hash)));
  } catch (error) {
    refused(error);
  }
  moved();
}
async function compare(ref: string): Promise<void> {
  try {
    showCompared(ref, await project.git.compare(ref));
  } catch (error) {
    refused(error);
  }
}

/* how many commits a branch has to take in and to push, as the title bar's arrows say it */
const sync = (ref: GitRef): string =>
  [ref.behind ? '↓' + ref.behind : '', ref.ahead ? '↑' + ref.ahead : ''].filter(Boolean).join(' ');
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
  if (ref.kind === 'tag') return [{ label: 'Checkout', action: () => void checkout(ref.name) }];
  return [
    !current && { label: 'Checkout', action: () => void checkout(ref.name) },
    { label: `New Branch from '${ref.name}'…`, action: () => askNewBranch(ref.name) },
    !current && '-',
    !current && { label: `Compare with '${here}'`, action: () => void compare(ref.name) },
    !current && '-',
    !current && {
      label: `Rebase '${here}' onto '${ref.name}'`,
      disabled: noBranch,
      action: () => run(git.rebase(ref.name)),
    },
    !current && {
      label: `Merge '${ref.name}' into '${here}'`,
      disabled: noBranch,
      action: () => run(git.merge(ref.name)),
    },
    local && '-',
    local && { label: 'Update', disabled: first, action: updateProject },
    local && { label: 'Push…', disabled: first, action: askPush },
    local && '-',
    local && { label: 'Rename…', action: () => askRename(ref.name) },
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
  /* in the order of their names, so that what is in a folder is together; the folder of the branch that is checked
     out comes first */
  const tree = (group: string, refs: readonly GitRef[]): BranchLine[] => {
    if (query) return flat(group, refs);
    const top = (name: string): string => name.split('/')[0];
    const leads = (ref: GitRef): number => Number(ref.kind !== 'local' || top(ref.name) !== top(git.branch));
    const lines: BranchLine[] = [];
    const folders = new Set<string>();
    for (const ref of [...refs].sort((a, b) => leads(a) - leads(b) || (a.name < b.name ? -1 : 1))) {
      const parts = ref.name.split('/');
      for (let depth = 0; depth < parts.length - 1; depth++) {
        const key = `${group}/${parts.slice(0, depth + 1).join('/')}`;
        if (folders.has(key)) continue;
        folders.add(key);
        lines.push({ key, label: parts[depth], depth, folder: true });
      }
      lines.push(lineOf(group, ref, parts.length - 1, parts[parts.length - 1]));
    }
    return lines;
  };
  const of = (kind: GitRef['kind']): GitRef[] => git.refs.filter(ref => ref.kind === kind);
  const recent = git.recent.flatMap(name => of('local').filter(ref => ref.name === name));
  return [
    { heading: 'Recent', lines: flat('recent', recent) },
    { heading: 'Local', lines: tree('local', of('local')) },
    { heading: 'Remote', lines: tree('remote', of('remote')) },
    { heading: 'Tags', lines: tree('tags', of('tag')) },
  ];
}

/* opens the Branches popup under the button that shows the branch, with the commands the title bar has above its own */
export function openBranches(button: HTMLElement, commands: readonly MenuItem[]): void {
  const raised = popupAt(button, choose =>
    h(Branches, {
      commands: [
        ...commands,
        { label: 'New Branch…', icon: 'plus', action: () => askNewBranch() },
        { label: 'Checkout Tag or Revision…', action: askRevision },
      ],
      groups: groupsOf,
      closed: [],
      choose,
    }),
  );
  if (raised) $<HTMLInputElement>('#br-q', raised).focus();
}
