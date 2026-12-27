/* Content, as the program answers it (research R8, R9): the text of an item's file and of the files beside the items,
   each with its version. A file that is not text, or is larger than what is opened, is answered with why it is not
   opened, and nothing of it is sent. A text is saved over the version it was read as, and changes only what was
   edited (FR-018, FR-020); a file an error disables is refused in the error's words (FR-025), unless the error is
   repaired in that file's own text. A file that is read-only on disk is read, and is not written (spec 097,
   research R10). Several documents are written as one command or not at all (spec 098, research R9). */
import * as text from '../text';
import type { Workspace } from './shared';
import type { Kind } from '../../../storage/gen/adp/storage/v1/catalogue_pb';
import { shownFromText } from './catalogue';
import { insideFormOf } from '../../../loader/service/insides';
import { SETTINGS_FILE, USER_SETTINGS_FILE, inSentence, keptName } from '../../../storage/rules/names-and-paths';
import type { Stats } from 'node:fs';
import { mayUse } from '../../../files';
import { constants, stat } from 'node:fs/promises';
import type { DiskProject } from '../project';
import { type DiskError, conflictError, disables, hasConflictMarkers, join } from '../../../disk/errors';
import { AS_TEXT } from './status';
import { Refused } from '../../../storage/backend';
import { OUTSIDE, partsOf } from '../paths';
import type { Node } from '../nodes';
import type { FolderForm } from '../../../platform/disk';
import { folderReaderOf } from '../../../loader/readers';
import { readSettings } from '../../../disk/write-settings';
import { nodeOf } from './node-of';
import { besidePath } from '../../../storage/pictures';
import { nth } from '../../../platform/present';

/* a file as it is answered: its text and its version, or why it is not opened */
interface Answered {
  text: string;
  version: string;
  notText: string;
  readOnly: boolean;
  /* whether its text can be saved: it is text, and no error keeps it from being written as text */
  editable: boolean;
  /* why it is not written, of a document that is shown and not changed */
  notWritten?: string;
}
const LEADS_OUT = 'It is a link in the file system that leads out of the project, and is not read.';
/* why a web page is not written: its tool shows it here, and what changes it is its files as text (spec 099, FR-007) */
/* what an element kept as the files of its folder says: it is shown, and not changed */
/* Whether a kind's tool shows here what its text holds and changes nothing. Where the files are examples each kind
   keeps its own tool (parts.ownTools), but one whose document holds items of its own (an ontology model its entity
   types): the program reads no item from inside a file, so its tool would show a model without them. */
export const fromText = (workspace: Workspace, kind: Kind): boolean =>
  shownFromText().has(kind.name) && (!workspace.parts?.ownTools || !!insideFormOf(kind.type));
export const shownWords = (kind: Kind): string => `A ${inSentence(kind.label)} is shown here, and not changed.`;

/* True where a file is read-only on disk: nobody may write it, as after `chmod a-w` and with the read-only mark of
   Windows, or the system does not let whoever runs the program write it. A save writes a file beside the one that is
   there and puts it in its place, which would replace such a file all the same; so it is asked first. */
export async function fixed(file: string, about: Stats): Promise<boolean> {
  if ((about.mode & 0o222) === 0) {
    return true;
  }
  return mayUse(file, constants.W_OK).then(
    () => false,
    () => true,
  );
}

const isSettings = (path: string): boolean => {
  const name = path.split('/').pop();
  return name === SETTINGS_FILE || name === USER_SETTINGS_FILE;
};
/* The error that keeps a file from being written as text. An error that is repaired in a file's own text does not: a
   conflict is resolved in the file that holds it, what is wrong in a settings file is put right in it, and so is a
   text its tool cannot read: by whoever opens it as text, and not by the tool, which would write over what it could
   not read, or over the two sides of a conflict. */
export const lockedBy = (disk: DiskProject, path: string, byTool = false): DiskError | undefined =>
  disk
    .errors()
    .find(
      error =>
        error.paths.includes(path) &&
        !(error.code === 'conflict' && !byTool) &&
        !(error.asText && !byTool) &&
        !(AS_TEXT.has(error.code) && isSettings(path)),
    );

/* the file at a path from the project's root folder: as its text, or as its bytes in base64 where it is the document of a
   kind whose file is no text (binary) */
export async function fileAt(disk: DiskProject, path: string, binary = false): Promise<Answered> {
  /* what the project is closed to is refused, and not answered as a file that cannot be shown */
  if (disk.as.closed?.(path, false)) {
    throw new Refused(OUTSIDE, disk.as.closedWords ?? '');
  }
  /* what a link to a branch or a tag brings is read, and never written */
  const linked = !!disk.linkAt(path);
  const readOnly = linked || !!disables(disk.errors(), path);
  let file: string;
  try {
    file = await disk.absolute(path);
  } catch (error) {
    /* a path that is written as a path of a project and leads out all the same goes through a link in the file
       system */
    if (!(error instanceof Refused) || error.code !== OUTSIDE) {
      throw error;
    }
    try {
      partsOf(path);
    } catch {
      throw error;
    }
    return { text: '', version: '', notText: LEADS_OUT, readOnly: true, editable: false };
  }
  const about = await stat(file).catch(() => null);
  if (!about) {
    throw new Refused('gone', `${path} is no longer there.`);
  }
  if (about.isDirectory()) {
    throw new Refused('invalid', `${path} is a folder.`);
  }
  /* a file that is too large is not read to say so */
  if (binary ? about.size > text.LARGEST_BINARY : text.tooLarge(about.size, path)) {
    const notText = binary ? text.TOO_LARGE_BINARY : text.tooLargeSaid(path);
    return { text: '', version: '', notText, readOnly, editable: false };
  }
  /* a file that is being written is read once it is filled (filled.ts) */
  const bytes = await disk.readFilled(file);
  const read = binary ? text.readBinary(bytes) : text.read(bytes, path);
  const version = text.versionOf(bytes);
  if ('notText' in read) {
    return { text: '', version, notText: read.notText, readOnly, editable: false };
  }
  /* a file that is read-only on disk is read like any other, and says that it is not written */
  const unwritten = await fixed(file, about);
  return {
    text: read.text,
    version,
    notText: '',
    readOnly: readOnly || unwritten,
    editable: !linked && !unwritten && !lockedBy(disk, path),
  };
}

/* The document of an element kept as the files of its folder (spec 099; project-format.md, section 12; a web page), as
   its tool reads it: made of the files its tool's folder form names and of what its `.adp` says of them. Its version
   is of all of them, so it is another when any of them is. One whose files cannot be read as one has no document, and
   says why: a file of it is not there, is not opened, is empty or holds a conflict, or they do not agree. None is
   made of a part of them (FR-017). */
export async function folderAt(
  disk: DiskProject,
  node: Node,
  kind: Kind,
  form: FolderForm<unknown>,
  written = false,
): Promise<Answered> {
  const reader = folderReaderOf(kind.type);
  const names = [...form.files, SETTINGS_FILE];
  const files = await Promise.all(
    names.map(name =>
      fileAt(disk, join(node.path, name)).catch((error: unknown) => {
        if (error instanceof Refused && error.code === 'gone') {
          return null;
        }
        throw error;
      }),
    ),
  );
  const version = text.versionOf(Buffer.from(files.map(file => file?.version ?? '').join('\n'), 'utf8'));
  /* where the files are examples its tool writes them (parts.ownTools): it is shown, and changed */
  const shown = written
    ? { version, readOnly: false, editable: false, notWritten: '' }
    : { version, readOnly: true, editable: false, notWritten: shownWords(kind) };
  const none = (why: string): Answered => ({ text: '', notText: why, ...shown });
  const a = inSentence(kind.label);
  for (const [at, file] of files.entries()) {
    const path = join(node.path, nth(names, at));
    if (!file) {
      return none(`"${node.found.name}" is a ${a} and its file, ${path}, is not there.`);
    }
    if (file.notText) {
      return none(`${path} is not opened. ${file.notText}`);
    }
    if (hasConflictMarkers(file.text)) {
      return none(conflictError(path, node.id).message);
    }
    if (names[at] !== SETTINGS_FILE && !file.text.trim()) {
      return none(`${path} cannot be read. It is empty.`);
    }
  }
  const adp = files.at(-1);
  if (!reader || !adp || files.some(file => !file)) {
    return none('');
  }
  const settings = readSettings(adp.text);
  if ('error' in settings) {
    return none(settings.error);
  }
  const read = reader.read(
    node.path,
    settings.settings,
    Object.fromEntries(form.files.map((name, at) => [name, files[at]?.text ?? ''])),
  );
  if ('unreadable' in read) {
    return none(`${join(node.path, read.unreadable)} cannot be read. ${read.why}`);
  }
  if ('error' in read) {
    return none(read.error);
  }
  return { text: JSON.stringify(read.document), notText: '', ...shown };
}

/* the largest file Save As in a browser saves */
export const SAVED_MOST = 100 * 1024 * 1024;
/* What Save As saves of an item, or of a file under it by its path from it: where it is from the project's root, and
   whether it is a folder. An item that is kept inside the file of another has no file of its own. */
export async function savedAt(
  disk: DiskProject,
  ownerId: string,
  under: string,
): Promise<{ path: string; folder: boolean; size: number; file: string }> {
  const owner = await nodeOf(disk, ownerId);
  if (under && !owner.found.folder) {
    throw new Refused('invalid', `${owner.found.name} is a file, and holds none.`);
  }
  const path = under ? join(owner.path, under) : owner.path;
  if (disk.as.closed?.(path, false)) {
    throw new Refused(OUTSIDE, disk.as.closedWords ?? '');
  }
  const file = await disk.absolute(path);
  const about = await stat(file).catch(() => null);
  if (!about) {
    throw new Refused('gone', `${path || 'The project'} is no longer there.`);
  }
  return { path, folder: about.isDirectory(), size: about.size, file };
}

/* where the document of an element is: its own file, or the first of the files its kind is kept as; none for a level,
   which has its settings and no document */
export function documentOf(disk: DiskProject, node: Node): string | undefined {
  if (!node.found.folder) {
    return node.path;
  }
  const kind = disk.kind(node);
  if (!kind?.storedFiles.length) {
    return undefined;
  }
  /* the document of a folder made before its file had another name is read under the name it had (ToolKind.also) */
  const name = keptName(nth(kind.storedFiles, 0), disk.calledOf(node));
  const there = node.held?.files;
  const before = there?.includes(name) ? undefined : kind.alsoSuffixes.find(older => there?.includes(older));
  return join(node.path, before ?? name);
}

/* the item whose document names a file, and the folder that document is in, from the project's root folder */
export async function folderOfDocument(disk: DiskProject, itemId: string): Promise<{ node: Node; folder: string }> {
  const node = await nodeOf(disk, itemId);
  const document = documentOf(disk, node);
  if (document === undefined) {
    throw new Refused('invalid', `${node.found.name} is a level, and has no document.`);
  }
  return { node, folder: document.split('/').slice(0, -1).join('/') };
}
/** The bytes of a file a document names by its path from the folder it is in: read where it is inside the project's root
    folder and no link leads out of it, and refused over 100 MB. */
export async function bytesBeside(disk: DiskProject, folder: string, address: string): Promise<Uint8Array> {
  const path = besidePath(folder, address);
  if (disk.as.closed?.(path, false)) {
    throw new Refused(OUTSIDE, disk.as.closedWords ?? '');
  }
  const file = await disk.absolute(path);
  const about = await stat(file).catch(() => null);
  if (!about?.isFile()) {
    throw new Refused('gone', `${path} is not there.`);
  }
  if (about.size > SAVED_MOST) {
    throw new Refused('invalid', `${path} is larger than 100 MB, and is not read.`);
  }
  return disk.readFilled(file);
}
/** The files under a folder beside a document, at any depth, by their paths from the folder the document is in. */
export async function filesBeside(disk: DiskProject, folder: string, under: string): Promise<string[]> {
  const from = besidePath(folder, under);
  return (await disk.filesUnder(from)).map(file => join(under, file.path));
}
/* a name no file of a folder has: the one given, or that with a number before its ending */
export function freeName(name: string, others: readonly string[]): string {
  const taken = new Set(others.map(other => other.toLowerCase()));
  const dot = name.lastIndexOf('.');
  const [stem, ending] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
  let free = name;
  for (let count = 2; taken.has(free.toLowerCase()); count++) {
    free = `${stem} ${count}${ending}`;
  }
  return free;
}
