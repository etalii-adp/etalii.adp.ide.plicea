/* The Commit tool window. */
import { h } from 'preact';
import { $, draw } from '../common/dom';
import { Commit } from './commit.tsx';
import { body } from './docks';
import { byId } from './model';
import { openDoc } from './open';
import { repaint, repaintAll } from './repaint';
import { keep, state } from './state';
import { act, project } from './storage';

/* the files a person took out of a commit, by item and file; every other changed file is in the next one, and these
   stay out until they are ticked again */
const left = new Set<string>();
const key = (itemId: string, file: string): string => itemId + '/' + file;

export function renderCommit(): void {
  const panel = body('commit');
  const git = project.git;
  const changes = git.changes;
  const ticked = (itemId: string, file: string): boolean => !left.has(key(itemId, file));
  const picked = changes.flatMap(group =>
    group.files.filter(file => ticked(group.item.id, file.file)).map(file => ({ item: group.item, file: file.file })),
  );
  const message = (): HTMLTextAreaElement => $<HTMLTextAreaElement>('#cm-msg', panel);
  /* ticks files in or out of the commit, and shows what that leaves */
  const tick = (itemId: string, files: readonly { readonly file: string }[], on: boolean): void => {
    for (const file of files) {
      if (on) left.delete(key(itemId, file.file));
      else left.add(key(itemId, file.file));
    }
    state.commitMessage = message().value;
    renderCommit();
    keep();
  };
  const commit = async (push: boolean): Promise<void> => {
    const field = message();
    if (!field.value.trim()) field.focus();
    if (!(await act(project.git.commit(field.value, picked, push)))) return;
    state.commitMessage = '';
    renderCommit();
    repaint('git');
    repaintAll();
    repaint('title');
  };
  draw(
    panel,
    h(Commit, {
      branch: git.branch,
      changes,
      ticked,
      picked: picked.length,
      message: state.commitMessage ?? git.suggestedMessage,
      on: {
        group: (group, on) => tick(changes[group].item.id, changes[group].files, on),
        file: (group, file, on) => tick(changes[group].item.id, [changes[group].files[file]], on),
        open: itemId => {
          const item = byId(itemId);
          if (item) openDoc(item);
        },
        message: text => {
          state.commitMessage = text;
          keep();
        },
        commit: push => void commit(push),
      },
    }),
  );
}
