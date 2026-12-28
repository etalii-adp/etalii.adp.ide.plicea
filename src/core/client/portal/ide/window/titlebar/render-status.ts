/* Draws the status bar, and shows when an error comes in. */
import { mine } from './titlebar-git';
import { state } from '../../state';
import { gitPart, languagePart, problemsPart } from '../given-parts';
import { openedProject, pageStorage } from '../../storage';
import { storageNote } from '../titlebar';
import { binary, crumbsOf, tabOf } from '../../model/shown-items';
import { KINDS } from '../../kinds';
import { viewOf } from '../../documents/views';
import { linkedRepos, modeOf, path, pathIn } from '../../model';
import { $, draw } from '../../../dom';
import { h } from 'preact';
import { Status } from '../titlebar.tsx';
import { levelOf } from '../../open';
import { menuAt } from '../../../dialogs/popups';
import { toggle } from '../docks';
import { nonEmpty, present } from '../../../../../platform/present';

/* the errors the status bar counted when it was drawn last, and how many times they grew in number since the page
   started: each time, the button that opens the Problems draws the eye again */
let errorsBefore = -1;
let risen = 0;

/* draws the status bar, for the selected item */
export function renderStatus(): void {
  mine.read();
  const item = state.selected;
  const count = (severity: string) =>
    problemsPart()
      .now()
      .filter(problem => problem.severity === severity).length;
  const errors = count('error');
  if (errors > errorsBefore && errorsBefore >= 0) {
    risen++;
  }
  errorsBefore = errors;
  const { branch, behind, ahead, fetched: when } = openedProject().git;
  const note = storageNote();
  const tab = tabOf(item);
  const code = tab
    ? false
    : item.pseudo
      ? !item.entries && !binary(item)
      : present(KINDS[item.kind], 'KINDS[item.kind]').tool === 'code';
  /* the language of a file whose text shows: one of a tool of text, or one another tool shows as its text now */
  const asText = code || (!tab && !item.pseudo && viewOf(item) === 'text');
  const language = (asText && !tab && languagePart()?.status(pathIn(item))) || null;
  draw(
    $('#status'),
    h(Status, {
      trail: crumbsOf(item)
        .map(crumb => crumb.name)
        .join(' › '),
      path: tab ? '' : path(item),
      id: item.id,
      errors,
      warnings: count('warning'),
      risen,
      view: item.entries
        ? 'Folder'
        : (nonEmpty(tab) ??
          (item.pseudo ? 'File' : modeOf(levelOf(item)) === 'files' ? 'File System' : 'Logical Structure')),
      code,
      language: language && {
        text: language.text,
        title: language.title,
        open: (button: HTMLElement) => {
          menuAt(button, language.menu());
        },
      },
      linked: linkedRepos().length,
      environments: openedProject().status.environments.map(environment => environment.note),
      git: !!gitPart(),
      branch,
      behind,
      ahead,
      fetched: when,
      storage: note ? { text: note, offline: pageStorage().state === 'offline' } : null,
      noRemote: gitPart()?.noRemote() ?? '',
      defineRemote: () => gitPart()?.manageRemotes(),
      toggle,
    }),
  );
}
