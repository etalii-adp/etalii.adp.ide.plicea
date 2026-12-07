/* The remotes of the project's repository (spec 106): adding one, and the warning of the status bar while there is
   none, which says where the commits stay and opens the set-up of a remote. */
import { h } from 'preact';
import { $ } from '../dom';
import { dialog } from '../popups';
import { commitsStay } from '../../storage';
import { AddRemoteForm } from './remotes.tsx';
import { repaintGit } from './repaint';
import { act, project } from './storage';

/* "Add Remote…": origin where the repository has none yet */
export function askAddRemote(): void {
  const name = project.git.remotes.some(remote => remote.name === 'origin') ? '' : 'origin';
  dialog('Define Remote', h(AddRemoteForm, { name }), 'OK', form => {
    const [named, address] = ['#rm-n', '#rm-a'].map(id => $<HTMLInputElement>(id, form).value.trim());
    void act(project.git.addRemote(named, address)).then(repaintGit);
  });
}

/* what the status bar warns of while the project's repository goes nowhere, or nothing (FR-010): not where git cannot
   be asked, nor before git was read */
export function noRemoteWarning(): string {
  const git = project.git;
  if (git.unavailable || (!git.branch && !git.refs.length) || git.remotes.length) return '';
  return `No remote: commits stay on ${commitsStay()}`;
}
