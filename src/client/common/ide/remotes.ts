/* The remotes of the project's repository (spec 106): Git › Manage Remotes…, which lists them and adds (with the quick
   set-up of the New Project wizard), renames, changes the address of and removes one; and the warning of the status
   bar while there is none, which says where the commits stay and opens Manage Remotes. */
import { h } from 'preact';
import { dialog } from '../popups';
import { commitsStay, visitsClone, type Done, type HostingServiceInfo } from '../../../storage';
import { PLICEA_REPOSITORY } from '../../../storage/remotes';
import { ManageRemotes } from './remotes.tsx';
import { repaintGit } from './repaint';
import { act, project, storage } from './storage';

/* the hosting services the quick set-up offers, read once: none where the storage has no list of them */
let hosting: readonly HostingServiceInfo[] | null = null;
export async function services(): Promise<readonly HostingServiceInfo[]> {
  if (hosting) return hosting;
  try {
    await storage.catalogue.loadWizard();
    hosting = storage.catalogue.hosting;
  } catch {
    hosting = [];
  }
  return hosting;
}

/* what a change of the remotes does: it is carried out, git's state is drawn again, and whether it was done is said */
async function change(command: Promise<Done>): Promise<boolean> {
  const done = await act(command);
  repaintGit();
  return done !== null;
}

/* "Manage Remotes…": with the set-up of a new remote open where the repository has none yet */
export async function askManageRemotes(): Promise<void> {
  const offered = await services();
  dialog(
    'Manage Remotes',
    h(ManageRemotes, {
      remotes: () => project.git.remotes,
      services: offered,
      projectName: () => project.info.name,
      adding: !project.git.remotes.length,
      /* the showcase's copy of the examples keeps where it comes from (FR-019) */
      readOnly: visitsClone() && project.git.remotes.some(remote => remote.address === PLICEA_REPOSITORY),
      add: (name: string, address: string) => change(project.git.addRemote(name, address)),
      rename: (from: string, to: string) => change(project.git.renameRemote(from, to)),
      setAddress: (name: string, address: string) => change(project.git.setRemoteAddress(name, address)),
      remove: (name: string) => change(project.git.removeRemote(name)),
    }),
    'Close',
    () => {},
  );
}

/* what the status bar warns of while the project's repository goes nowhere, or nothing (FR-010): not where git cannot
   be asked, nor before git was read */
export function noRemoteWarning(): string {
  const git = project.git;
  if (git.unavailable || (!git.branch && !git.refs.length) || git.remotes.length) return '';
  return `No remote: commits stay ${commitsStay()}`;
}
