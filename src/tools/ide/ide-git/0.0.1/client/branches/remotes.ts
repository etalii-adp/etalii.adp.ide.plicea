/* The remotes of the project's repository (spec 106): Git › Manage Remotes, which lists them and adds (with the quick
   set-up of the New Project wizard), renames, changes the address of and removes one; and the warning of the status
   bar while there is none, which says where the commits stay and opens Manage Remotes. */
import { h } from 'preact';
import { dialog } from '../reach';
import type { Done, HostingServiceInfo } from '../../../../../../core/client/portal/tool/kit';
import { commitsStay, visitsClone } from '../reach';
import { PLICEA_REPOSITORY } from '../../../../../../core/storage/remotes';
import { ManageRemotes } from './remotes.tsx';
import { act, project, storage } from '../reach';
import { nth } from '../../../../../../core/platform/present';

/* the hosting services the quick set-up offers, read once: none where the storage has no list of them */
let hosting: readonly HostingServiceInfo[] | null = null;
/* The hosting services a remote can be on, read once. */
export async function services(): Promise<readonly HostingServiceInfo[]> {
  if (hosting) {
    return hosting;
  }
  try {
    await storage.catalogue.loadWizard();
    hosting = storage.catalogue.hosting;
  } catch {
    hosting = [];
  }
  return hosting;
}

/* what a change of the remotes does: it is carried out, and whether it was done is said; what it changed in git's
   store draws what shows it */
async function change(command: Promise<Done>): Promise<boolean> {
  const done = await act(command);
  return done !== null;
}

/* "Manage Remotes": with the set-up of a new remote open where the repository has none yet. Where the project has
   linked repositories it shows each of them too, starting with the first that goes nowhere (FR-010, FR-011). */
export async function askManageRemotes(root = goingNowhere()[0]?.id ?? ''): Promise<void> {
  const offered = await services();
  const nowhere = new Set(goingNowhere().map(one => one.id));
  const linked = (id: string) => project.git.linked.find(one => one.id === id);
  dialog(
    'Manage Remotes',
    h(ManageRemotes, {
      remotes: (id: string) => (id ? (linked(id)?.remotes ?? []) : project.git.remotes),
      repositories: project.git.linked.length
        ? [
            { id: '', name: project.info.name, nowhere: nowhere.has('') },
            ...project.git.linked.map(one => ({ id: one.id, name: one.name, nowhere: nowhere.has(one.id) })),
          ]
        : [],
      root,
      linkedWhy: (id: string) => {
        const one = id ? linked(id) : undefined;
        if (!one || (one.editable && one.repository)) {
          return '';
        }
        if (!one.repository) {
          return `${one.name} is read from the project's own repository: it goes where the project goes.`;
        }
        const where = one.remotes.length ? '' : ` Its commits stay ${commitsStay()}.`;
        return `${one.name} is a linked repository: it is read here, and nothing of it is changed. Define its remotes where it is, at ${one.repository}, by opening it as a project.${where}`;
      },
      services: offered,
      projectName: () => project.info.name,
      adding: !root && !project.git.remotes.length,
      /* the online version's copy of the examples keeps where it comes from (FR-019) */
      readOnly: visitsClone() && project.git.remotes.some(remote => remote.address === PLICEA_REPOSITORY),
      add: (name: string, address: string, to: string) => change(project.git.addRemote(name, address, to)),
      rename: (from: string, to: string, of: string) => change(project.git.renameRemote(from, to, of)),
      setAddress: (name: string, address: string, of: string) =>
        change(project.git.setRemoteAddress(name, address, of)),
      remove: (name: string, of: string) => change(project.git.removeRemote(name, of)),
    }),
    'Close',
    () => {
      /* nothing to do */
    },
  );
}

/* The repositories of the project that go nowhere (FR-010): its own, where git was read and has no remote, and each
   linked one that is a folder of this computer whose repository has none. By the root, empty for the project's own,
   and the name each shows by. */
export function goingNowhere(): Array<{ id: string; name: string }> {
  const git = project.git;
  const own = !git.unavailable && (git.branch || git.refs.length) && !git.remotes.length;
  return [
    ...(own ? [{ id: '', name: project.info.name }] : []),
    ...git.linked.filter(one => one.repository && !one.remotes.length).map(({ id, name }) => ({ id, name })),
  ];
}

/* what the status bar warns of while a repository of the project goes nowhere, or nothing (FR-010) */
export function noRemoteWarning(): string {
  const nowhere = goingNowhere();
  if (!nowhere.length) {
    return '';
  }
  if (nowhere.length > 1) {
    return `${nowhere.length} repositories have no remote: their commits stay ${commitsStay()}`;
  }
  return nth(nowhere, 0).id
    ? `No remote for ${nth(nowhere, 0).name}: its commits stay ${commitsStay()}`
    : `No remote: commits stay ${commitsStay()}`;
}
