/* What the Commit window opens: a difference, a file and its first line. */
import type { CommitLine } from './commit-shared';
import { nth, present } from '../../../../../core/platform/present';
import {
  annotate,
  asText,
  askConflicts,
  byId,
  diffLocal,
  fileUnder,
  openDoc,
  storedAsFiles,
} from '../../../ide-git/0.0.1/client/public';
import type { FileOf, Item } from '../../../../../core/client/common/tool/kit';

/* "Show Diff": what is checked out beside the file of a row as it is on disk, in a tab of the document area. A file
   in conflict has no such difference: what becomes of it is asked. */
export function showDiff(line: CommitLine | undefined): void {
  const of = line && fileIn(line);
  if (of && present(line.file, 'line.file').vcs === 'C') {
    askConflicts();
  } else if (of) {
    diffLocal(of.file, of.name, present(line.file, 'line.file').was);
  }
}

/* the file of a row as git is asked for it, and what it is called */
export const fileIn = (line: CommitLine): { file: FileOf; name: string } | undefined =>
  line.group && line.file
    ? {
        file: { item: line.group.item, file: line.file.file },
        name: line.file.file.slice(line.file.file.lastIndexOf('/') + 1),
      }
    : undefined;

/* what the file of a row opens as in the editor, where it opens there as a text: the item itself, or a file in the
   folder of an item that is kept as one */
export function textOf(line: CommitLine): Item | undefined {
  if (!line.group || !line.file) {
    return undefined;
  }
  const item = byId(line.group.item.id);
  if (!item) {
    return undefined;
  }
  const within = item.children ?? storedAsFiles(item);
  const opens = !within ? item : line.file.file.includes('/') ? undefined : fileUnder(item, line.file.file);
  return opens && asText(opens) ? opens : undefined;
}

/* "Annotate with Git Blame": the file of a row in the editor, each line with the commit that last changed it */
export function annotateFile(line: CommitLine): void {
  const opens = textOf(line);
  if (!opens) {
    return;
  }
  openDoc(opens, 'editor');
  annotate(opens);
}

/* "Jump to Source": the item a row is of, in the document area */
export function jump(line: CommitLine): void {
  const item = line.group && byId(line.group.item.id);
  if (item) {
    openDoc(item);
  }
}

/* the first line of a message, short enough for a menu */
export const firstLine = (message: string): string => {
  const line = nth(message.split('\n'), 0);
  return line.length > 60 ? line.slice(0, 59) + '…' : line;
};
