/* Content, as the program answers it (research R8, R9): the text of an item's file and of the files beside the items,
   each with its version. A file that is not text, or is larger than what is opened, is answered with why it is not
   opened, and nothing of it is sent. A text is saved over the version it was read as, and changes only what was
   edited (FR-018, FR-020); a file an error disables is refused in the error's words (FR-025), unless the error is
   repaired in that file's own text. A file that is read-only on disk is read, and is not written (spec 097,
   research R10). Several documents are written as one command or not at all (spec 098, research R9). */
import type { Stats } from 'node:fs';
import { constants, stat } from 'node:fs/promises';
import { mayUse, readBytes } from '../../../files';
import { Refused } from '../../../storage/backend';
import type { Call } from '../../common/core';
import { folderOf } from '../../common/project';
import { conflictError, disables, hasConflictMarkers, join, type DiskError } from '../../../disk/errors';
import type { FolderForm } from '../../../platform/disk';
import { folderReaderOf } from '../../../loader/readers';
import { insideFormOf } from '../../../loader/service/insides';
import { readSettings, writeSettings } from '../../../disk/settings';
import type { Settings } from '../../../platform/adp-file';
import { Content } from '../../../storage/gen/adp/storage/v1/content_pb';
import { inSentence, keptName, SETTINGS_FILE, USER_SETTINGS_FILE } from '../../../storage/rules';
import type { Kind } from '../../../storage/gen/adp/storage/v1/catalogue_pb';
import { OUTSIDE, partsOf } from '../paths';
import type { DiskProject } from '../project';
import { READ_ONLY, readOnly as fromLink, type Node } from '../nodes';
import * as text from '../text';
import { ignoredOf } from '../ignored';
import { refusedIn } from '../../../disk/names';
import { besideAddress, besidePath, PICTURE_MOST, pictureOf, picturePath } from '../../../storage/pictures';
import { CONFLICT, type Step } from '../write';
import { carryOut, inTurn } from './history';
import type { Opened } from './opened';
import type { LinkChange, Workspace } from './shared';
import { rename } from '../hierarchy';
import { nodeOf } from './node-of';
import { shownFromText, SHOWN_WORDS } from './catalogue';
import { AS_TEXT } from './status';
import { bytesOf, isBase64 } from '../../../platform/base64';
import { perhaps, present } from '../../../platform/present';
import { drop } from '../../../platform/drop';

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
const fromText = (workspace: Workspace, kind: Kind): boolean =>
  shownFromText().has(kind.name) && (!workspace.parts?.ownTools || !!insideFormOf(kind.type));
const shownWords = (kind: Kind): string => `A ${inSentence(kind.label)} is shown here, and not changed.`;

/* True where a file is read-only on disk: nobody may write it, as after `chmod a-w` and with the read-only mark of
   Windows, or the system does not let whoever runs the program write it. A save writes a file beside the one that is
   there and puts it in its place, which would replace such a file all the same; so it is asked first. */
async function fixed(file: string, about: Stats): Promise<boolean> {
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
async function fileAt(disk: DiskProject, path: string, binary = false): Promise<Answered> {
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
async function folderAt(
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
    const path = join(node.path, names[at]);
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
const SAVED_MOST = 100 * 1024 * 1024;
/* What Save As saves of an item, or of a file under it by its path from it: where it is from the project's root, and
   whether it is a folder. An item that is kept inside the file of another has no file of its own. */
async function savedAt(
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
  const name = keptName(kind.storedFiles[0], disk.calledOf(node));
  const there = node.held?.files;
  const before = there?.includes(name) ? undefined : kind.alsoSuffixes.find(older => there?.includes(older));
  return join(node.path, before ?? name);
}

/* the item whose document names a file, and the folder that document is in, from the project's root folder */
async function folderOfDocument(disk: DiskProject, itemId: string): Promise<{ node: Node; folder: string }> {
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
function freeName(name: string, others: readonly string[]): string {
  const taken = new Set(others.map(other => other.toLowerCase()));
  const dot = name.lastIndexOf('.');
  const [stem, ending] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
  let free = name;
  for (let count = 2; taken.has(free.toLowerCase()); count++) {
    free = `${stem} ${count}${ending}`;
  }
  return free;
}

/* What saving a text to a file at a path from the project's root folder, over the version it was read as, comes to:
   the version the file has afterwards, and the step that writes it, which is none where the text is the file as it
   is. Refused with `conflict` where the file is another version by now. Nothing is written here. */
export async function saving(
  opened: Opened,
  path: string,
  base: string,
  written: string,
  byTool = false,
  /* true for a file beside the elements, which its first save makes where it is not there */
  beside = false,
  /* true where what is written is the bytes of the file in base64 (ToolKind.binary) */
  binary = false,
): Promise<{ version: string; step?: Step }> {
  const { disk } = opened;
  await disk.ready();
  const linked = disk.linkAt(path);
  if (linked) {
    throw fromLink(linked);
  }
  const locked = lockedBy(disk, path, byTool);
  if (locked) {
    throw new Refused('disabled', locked.message);
  }
  if (written.includes('\0')) {
    throw new Refused('invalid', 'A text holds no NUL character.');
  }
  let bytes: Uint8Array;
  let unwritten: boolean;
  try {
    const file = await disk.absolute(path);
    bytes = await readBytes(file);
    unwritten = await fixed(file, await stat(file));
  } catch (error) {
    if (error instanceof Refused) {
      throw error;
    }
    /* A file beside the elements that is not there and was read as not there is made by its first save, as the
       registration a tool keeps beside its document (rules.ts, isRegistration); taking the command back takes the
       file away again. A document of an item is never made this way: its item is, by adding it. */
    if (beside && base === '' && (error as NodeJS.ErrnoException).code === 'ENOENT') {
      const made = new TextEncoder().encode(written);
      if (text.tooLarge(made.length, path)) {
        throw new Refused('invalid', `${path} is not saved. ${text.tooLargeSaid(path)}`);
      }
      return { version: text.versionOf(made), step: { do: 'write', path, bytes: made, base: null } };
    }
    throw new Refused('gone', `${path} is no longer there.`);
  }
  if (unwritten) {
    throw new Refused(READ_ONLY, `${path} is read-only on disk. Nothing was written.`);
  }
  const version = text.versionOf(bytes);
  if (version !== base) {
    throw new Refused(CONFLICT, `${path} changed on disk since it was opened here. Nothing was written.`);
  }
  if (binary) {
    if (!written || !isBase64(written)) {
      throw new Refused('invalid', `${path} is not saved: what was written is no file.`);
    }
    const now = bytesOf(written);
    if (now.length > text.LARGEST_BINARY) {
      throw new Refused('invalid', `${path} is not saved. ${text.TOO_LARGE_BINARY}`);
    }
    const next = text.versionOf(now);
    return next === version ? { version } : { version: next, step: { do: 'write', path, bytes: now, base: version } };
  }
  const read = text.read(bytes, path);
  if ('notText' in read) {
    throw new Refused('invalid', `${path} is not saved as text. ${read.notText}`);
  }
  const now = text.saved(bytes, written, path);
  if (text.tooLarge(now.length, path)) {
    throw new Refused('invalid', `${path} is not saved. ${text.tooLargeSaid(path)}`);
  }
  if (Buffer.compare(now, bytes) === 0) {
    return { version };
  }
  return { version: text.versionOf(now), step: { do: 'write', path, bytes: now, base: version } };
}

/* The steps a write of a document brings with it: where a linked item took another name in it, every other document
   that holds its id follows, as the tool that links items says (ide-links, Workspace.follows), in the same command. A
   document that is written in the same command already is left to that write. */
async function followed(
  workspace: Workspace,
  opened: Opened,
  path: string,
  written: string,
  writing: readonly string[] = [],
): Promise<Step[]> {
  if (!workspace.follows) {
    return [];
  }
  return linkSteps(opened, await workspace.follows(opened, path, written), writing);
}

/** The steps of what linking changes (ide-links): a document's text written over the version it was read as, or an
    element named again as Rename names it. A document that is written in the same command already is left to that
    write. */
export async function linkSteps(
  opened: Opened,
  changes: readonly LinkChange[],
  writing: readonly string[] = [],
): Promise<Step[]> {
  const steps: Step[] = [];
  for (const change of changes) {
    if ('rename' in change) {
      const node = opened.disk.node(change.rename);
      const worked = node ? await rename(opened.disk, node, change.name) : undefined;
      if (worked) {
        steps.push(...worked.steps);
      }
      continue;
    }
    if (writing.includes(change.path)) {
      continue;
    }
    const { step } = await saving(opened, change.path, change.version, change.text, true);
    if (step) {
      steps.push(step);
    }
  }
  return steps;
}

/* Saves the text of a file at a path from the project's root folder, over the version it was read as. Refused with
   `conflict` where the file is another version by now, and nothing is written then. A text that is the file as it
   is writes nothing. */
async function save(
  workspace: Workspace,
  opened: Opened,
  call: Call,
  path: string,
  base: string,
  written: string,
  byTool = false,
  collaborated = false,
  binary = false,
): Promise<{ version: string }> {
  const { version, step } = await saving(opened, path, base, written, byTool, false, binary);
  if (step) {
    await carryOut(
      workspace,
      opened,
      call,
      `Edit ${path.split('/').pop()}`,
      [step, ...(binary ? [] : await followed(workspace, opened, path, written))],
      /* what a person types is one command with what was typed before it; what a tool writes is a command each time */
      !byTool,
      !collaborated,
    );
  }
  return { version };
}

/* Writes the document of an element kept as the files of its folder: each file its tool's folder form writes of the
   document, and the lines of its .adp the form keeps of it, over the version the document was read as. The steps are
   one command. */
async function saveFolder(
  workspace: Workspace,
  opened: Opened,
  call: Call,
  node: Node,
  form: FolderForm<unknown>,
  base: string,
  written: string,
): Promise<{ version: string }> {
  const { disk } = opened;
  const kind = present(disk.kind(node), 'disk.kind(node)');
  const before = await folderAt(disk, node, kind, form, true);
  if (before.version !== base) {
    throw new Refused(CONFLICT, `${node.path} changed on disk since it was opened here. Nothing was written.`);
  }
  let document: unknown;
  try {
    document = JSON.parse(written);
  } catch {
    throw new Refused('invalid', `What was written of ${node.found.name} is not its document.`);
  }
  const texts = form.write(node.found.name, document);
  const adpPath = join(node.path, SETTINGS_FILE);
  const adp = await fileAt(disk, adpPath);
  const settings = readSettings(adp.text);
  if ('error' in settings) {
    throw new Refused('invalid', settings.error);
  }
  const kept: Settings = { ...settings.settings };
  for (const [key, value] of Object.entries(form.settings(document)) as Array<[keyof Settings, never]>) {
    if (perhaps<unknown>(value) === undefined) {
      drop(kept, key);
    } else {
      kept[key] = value;
    }
  }
  const steps: Step[] = [];
  for (const name of form.files) {
    const path = join(node.path, name);
    const { step } = await saving(opened, path, (await fileAt(disk, path)).version, texts[name] ?? '', true);
    if (step) {
      steps.push(step);
    }
  }
  const { step } = await saving(opened, adpPath, adp.version, writeSettings(kept), true);
  if (step) {
    steps.push(step);
  }
  if (steps.length) {
    await carryOut(workspace, opened, call, `Edit ${node.found.name}`, steps);
  }
  return { version: (await folderAt(disk, node, kind, form, true)).version };
}

/* where the document of an item is written by its tool, whether it is written as a tool writes, and whether it is the bytes
   of its file */
function writtenTo(disk: DiskProject, node: Node): { path: string; byTool: boolean; binary: boolean } {
  const path = documentOf(disk, node);
  if (path === undefined) {
    throw new Refused('invalid', `${node.found.name} is a level, and has no document.`);
  }
  const kind = disk.kind(node);
  /* an element kept as the files of its folder is shown, and neither its tool nor a text that is typed as its document
     changes its files */
  if (kind && folderOf(kind)) {
    throw new Refused(READ_ONLY, shownWords(kind));
  }
  return { path, byTool: !!kind?.files && !!kind.tool && kind.tool !== 'code', binary: !!kind?.binary };
}

/* Has the workspace's server answer the calls of Content: what the items of a project hold. */
export function serveContent(workspace: Workspace): void {
  const { server } = workspace;
  const opened = (request: { projectId: string }, call: Call): Promise<Opened> =>
    workspace.opened.of(call, request.projectId);

  server.on(
    Content.method.read,
    async (request, call) => {
      const { disk } = await opened(request, call);
      const node = await nodeOf(disk, request.itemId);
      if (node.found.folder && disk.kind(node)?.alsoSuffixes.length) {
        await disk.children(node);
      }
      const path = documentOf(disk, node);
      if (path === undefined) {
        /* a folder whose own .adp cannot be read is of no kind: it has no document, and says why (FR-017) */
        const unread = node.found.folder
          ? disk.errors().find(error => error.itemId === node.id && error.code === 'unreadable-settings')
          : undefined;
        return unread
          ? { itemId: node.id, revision: 1, notText: unread.message, readOnly: true, editable: false }
          : { itemId: node.id, revision: 1 };
      }
      const kind = disk.kind(node);
      /* an element kept as the files of its folder is several files, and no file is its document as the tool reads it */
      const form = kind && folderOf(kind);
      if (kind && form) {
        return {
          itemId: node.id,
          revision: 1,
          ...(await folderAt(disk, node, kind, form, !!workspace.parts?.ownTools)),
        };
      }
      /* a kind whose tool shows its text read-only: drawn from the file as it is, which only its text changes */
      if (kind && fromText(workspace, kind)) {
        return { itemId: node.id, revision: 1, ...(await fileAt(disk, path)), notWritten: SHOWN_WORDS };
      }
      return { itemId: node.id, revision: 1, ...(await fileAt(disk, path, !!kind?.binary)) };
    },
    true,
  );

  server.on(
    Content.method.readFile,
    async (request, call) => {
      const { disk } = await opened(request, call);
      const owner = await nodeOf(disk, request.ownerId);
      if (!owner.found.folder) {
        throw new Refused('invalid', `${owner.found.name} is a file, and holds none.`);
      }
      const name = request.path.split('/').pop() ?? '';
      return {
        ...(await fileAt(disk, join(owner.path, request.path))),
        syntax: name === SETTINGS_FILE || name === USER_SETTINGS_FILE ? 'settings' : '',
      };
    },
    true,
  );

  /* What Save As in a browser saves: the files under an item or a file of the File System view where it is a folder,
     and the bytes of each, read where they are inside the root folder and no link leads out of them */
  server.on(
    Content.method.listFiles,
    async (request, call) => {
      const { disk } = await opened(request, call);
      const { path, folder } = await savedAt(disk, request.ownerId, request.path);
      if (!folder) {
        return { folder: false, files: [] };
      }
      const files = await disk.filesUnder(path);
      return { folder: true, files: files.map(file => ({ path: file.path, size: BigInt(file.size) })) };
    },
    true,
  );
  server.on(
    Content.method.readBytes,
    async (request, call) => {
      const { disk } = await opened(request, call);
      const { path, folder, size, file } = await savedAt(disk, request.ownerId, request.path);
      if (folder) {
        throw new Refused('invalid', `${path} is a folder.`);
      }
      if (size > SAVED_MOST) {
        throw new Refused('invalid', `${path} is larger than 100 MB, and is not saved.`);
      }
      return { bytes: await disk.readFilled(file) };
    },
    true,
  );

  /* those of some files under an item that git ignores, which a collaboration keeps from its guests */
  server.on(
    Content.method.findIgnored,
    async (request, call) => {
      const { disk } = await opened(request, call);
      const owner = await nodeOf(disk, request.ownerId);
      const files = new Map(request.paths.map(path => [join(owner.path, path), path]));
      const out = await ignoredOf(disk, [...files.keys()]);
      return { paths: [...files].flatMap(([at, path]) => (out.has(at) ? [path] : [])) };
    },
    true,
  );

  /* A picture a document shows that is a file of the project (spec 107): read where it is inside the root folder and
     no link leads out of it, and refused where it is none, by its first bytes, or larger than 5 MB. */
  server.on(
    Content.method.readPicture,
    async (request, call) => {
      const { disk } = await opened(request, call);
      const node = await nodeOf(disk, request.itemId);
      const document = documentOf(disk, node);
      if (document === undefined) {
        throw new Refused('invalid', `${node.found.name} is a level, and has no document.`);
      }
      const path = picturePath(document.split('/').slice(0, -1).join('/'), request.path);
      if (disk.as.closed?.(path, false)) {
        throw new Refused(OUTSIDE, disk.as.closedWords ?? '');
      }
      const file = await disk.absolute(path);
      const about = await stat(file).catch(() => null);
      if (!about?.isFile()) {
        throw new Refused('gone', `${path} is not there.`);
      }
      if (about.size > PICTURE_MOST) {
        throw new Refused('invalid', `${path} is larger than 5 MB, and is not shown.`);
      }
      return pictureOf(path, await readBytes(file));
    },
    true,
  );

  /* A file a document names by its path from the folder it is in, as the PDF file of a PDF document: its bytes, the
     files of the project it could name, and one added beside it. */
  server.on(
    Content.method.readBeside,
    async (request, call) => {
      const { disk } = await opened(request, call);
      const { folder } = await folderOfDocument(disk, request.itemId);
      return { bytes: await bytesBeside(disk, folder, request.path) };
    },
    true,
  );
  server.on(
    Content.method.findBeside,
    async (request, call) => {
      const { disk } = await opened(request, call);
      const { folder } = await folderOfDocument(disk, request.itemId);
      const found = await disk.filesEnding(request.ending);
      return { paths: found.map(path => besideAddress(folder, path)) };
    },
    true,
  );
  server.on(Content.method.addBeside, async (request, call) => {
    const project = await opened(request, call);
    /* beside the document of the item, or, of a level, which has none, in its own folder */
    const level = await nodeOf(project.disk, request.itemId);
    const folder =
      level.found.folder && documentOf(project.disk, level) === undefined
        ? level.path
        : (await folderOfDocument(project.disk, request.itemId)).folder;
    if (request.bytes.length > SAVED_MOST) {
      throw new Refused('invalid', `${request.name} is larger than 100 MB, and is not added.`);
    }
    return inTurn(project, async () => {
      await project.disk.ready();
      const others = await project.disk.names(folder);
      const name = freeName(request.name.trim(), others);
      const why = refusedIn(name, others);
      if (why) {
        throw new Refused('invalid', why);
      }
      const path = join(folder, name);
      project.disk.writable(path);
      await carryOut(workspace, project, call, `Add ${name}`, [
        { do: 'write', path, bytes: request.bytes, base: null },
      ]);
      return { path: name, message: '' };
    });
  });

  /* the document of an item, as text */
  server.on(Content.method.write, async (request, call) => {
    const project = await opened(request, call);
    const node = await nodeOf(project.disk, request.itemId);
    /* An element whose tool is not the text editor is written by that tool, unless it is its text that a person
       typed in: that is written as its file as text is, which is a file beside it. A document that is an .adp of its
       own and cannot be read does not say which kind it is: it is an element of no kind, which shows as its text and
       is repaired there by a person. */
    /* an element kept as the files of its folder, where the files are examples: its tool's document is written to
       each of them and to what its .adp keeps of it, as one command; and so is what a collaboration changed of it, which
       a person whose project shows the element as its files works on with others all the same */
    const form = project.disk.kind(node) && folderOf(present(project.disk.kind(node), 'project.disk.kind(node)'));
    if (form && (!!workspace.parts?.ownTools || request.collaborated) && !request.typed) {
      return inTurn(project, () => saveFolder(workspace, project, call, node, form, request.baseVersion, request.text));
    }
    const { path, byTool, binary } = writtenTo(project.disk, node);
    /* the tool of a kind that is shown from its text writes nothing: only what a person typed in its text is saved,
       and what others changed of it in a collaboration */
    const kind = project.disk.kind(node);
    if (kind && fromText(workspace, kind) && !request.typed && !request.collaborated) {
      throw new Refused('read-only', SHOWN_WORDS);
    }
    return inTurn(project, () =>
      save(
        workspace,
        project,
        call,
        path,
        request.baseVersion,
        request.text,
        byTool && !request.typed,
        request.collaborated,
        binary,
      ),
    );
  });

  /* Several documents as one command (spec 098, research R9), each written as its tool writes it: every one of them
     is worked out against the file as it is before any is written, so that what is refused leaves all of them as
     they were, and the steps that write them are one command, which one Undo takes back. */
  server.on(Content.method.writeSeveral, async (request, call) => {
    const project = await opened(request, call);
    /* a document is its item's, written as its tool writes it; a file beside the items (owner and path) is written
       as WriteFile writes one (etalii.adp spec 120) */
    const files = await Promise.all(
      request.documents.map(async document => {
        if (!document.ownerId) {
          const node = await nodeOf(project.disk, document.itemId);
          return { ...writtenTo(project.disk, node), beside: false, name: node.found.name };
        }
        const owner = await nodeOf(project.disk, document.ownerId);
        if (!owner.found.folder) {
          throw new Refused('invalid', `${owner.found.name} is a file, and holds none.`);
        }
        if (!document.path) {
          throw new Refused('invalid', `A file in ${owner.found.name} is named by its path.`);
        }
        return {
          path: join(owner.path, document.path),
          byTool: false,
          binary: false,
          beside: true,
          name: document.path.split('/').pop() ?? '',
        };
      }),
    );
    if (new Set(files.map(file => file.path)).size !== files.length) {
      throw new Refused('invalid', 'A document is written once in a command.');
    }
    return inTurn(project, async () => {
      const saved: Array<Awaited<ReturnType<typeof saving>>> = [];
      for (const [at, { path, byTool, beside, binary }] of files.entries()) {
        const { baseVersion, text: now } = request.documents[at];
        saved.push(await saving(project, path, baseVersion, now, byTool, beside, binary));
      }
      const steps = saved.flatMap(one => (one.step ? [one.step] : []));
      const paths = files.map(one => one.path);
      for (const [at, { path }] of files.entries()) {
        if (saved[at].step && !files[at].binary) {
          steps.push(...(await followed(workspace, project, path, request.documents[at].text, paths)));
        }
      }
      const label = request.label || `Edit ${files.map(file => file.name).join(', ')}`;
      if (steps.length) {
        await carryOut(workspace, project, call, label, steps);
      }
      return { versions: saved.map(one => one.version) };
    });
  });

  /* a file beside the items, a settings file among them */
  server.on(Content.method.writeFile, async (request, call) => {
    const project = await opened(request, call);
    const owner = await nodeOf(project.disk, request.ownerId);
    if (!owner.found.folder) {
      throw new Refused('invalid', `${owner.found.name} is a file, and holds none.`);
    }
    return inTurn(project, () =>
      save(workspace, project, call, join(owner.path, request.path), request.baseVersion, request.text),
    );
  });
}

/** The document of an item as its tool reads it, for the agent a person set: its text, the version it was read as,
    and whether its tool writes it. */
export async function documentForAgent(
  opened: Opened,
  itemId: string,
): Promise<{ node: Node; text: string; version: string; editable: boolean }> {
  const { disk } = opened;
  const node = await nodeOf(disk, itemId);
  const { path, binary } = writtenTo(disk, node);
  const file = await fileAt(disk, path, binary);
  if (file.notText) {
    throw new Refused('invalid', `${node.found.name} is not opened. ${file.notText}`);
  }
  return { node, text: file.text, version: file.version, editable: file.editable && !file.readOnly };
}

/* the file a tool keeps beside a document, as it is; none where it is not there */
async function besideNow(disk: DiskProject, path: string): Promise<{ text: string; version: string } | undefined> {
  if (!(await stat(await disk.absolute(path)).catch(() => null))) {
    return undefined;
  }
  const file = await fileAt(disk, path);
  if (file.notText) {
    throw new Refused('invalid', `${path} is not read. ${file.notText}`);
  }
  return file;
}

/** Changes the document of an item for the agent a person set, as its tool writes it: worked out from the file as it
    is when its turn comes, and written as one command of the person who asked, under a label of its own, so that
    Undo takes it back and every window that shows it follows. A change that leaves the text as it was writes
    nothing. A tool that keeps a file beside the document names it by the name of the document's: change is given its
    text, none where it is not there, and what it answers for it is written in the same command. Answers what change
    answered. */
export function changeForAgent<T>(
  workspace: Workspace,
  opened: Opened,
  call: Call,
  itemId: string,
  change: (
    text: string,
    file: string,
    beside?: string,
  ) => { text?: string; beside?: string; label?: string; answer: T },
  besideOf?: (file: string) => string,
): Promise<T> {
  return inTurn(opened, async () => {
    const { node, text: was, version, editable } = await documentForAgent(opened, itemId);
    if (!editable) {
      throw new Refused(READ_ONLY, `${node.found.name} cannot be changed here.`);
    }
    const { path, binary } = writtenTo(opened.disk, node);
    const [folder, name] = [path.split('/').slice(0, -1).join('/'), path.slice(path.lastIndexOf('/') + 1)];
    const other = besideOf && join(folder, besideOf(name));
    const beside = other === undefined ? undefined : await besideNow(opened.disk, other);
    const changed = change(was, name, beside?.text);
    const steps: Step[] = [];
    if (changed.text !== undefined && changed.text !== was) {
      const { step } = await saving(opened, path, version, changed.text, true, false, binary);
      steps.push(...(step ? [step, ...(binary ? [] : await followed(workspace, opened, path, changed.text))] : []));
    }
    if (other !== undefined && changed.beside !== undefined && changed.beside !== beside?.text) {
      const { step } = await saving(opened, other, beside?.version ?? '', changed.beside, false, true);
      steps.push(...(step ? [step] : []));
    }
    if (steps.length) {
      await carryOut(workspace, opened, call, changed.label ?? `Edit ${node.found.name}`, steps);
    }
    return changed.answer;
  });
}

/** A file of the project as its text, for the agent a person set: that of an item, by the path of its document, or one
    beside the items; with whether its text can be saved. */
export async function fileForAgent(
  opened: Opened,
  path: string,
): Promise<{ text: string; version: string; editable: boolean }> {
  const file = await fileAt(opened.disk, path);
  if (file.notText) {
    throw new Refused('invalid', `${path} is not opened. ${file.notText}`);
  }
  return { text: file.text, version: file.version, editable: file.editable && !file.readOnly };
}

/** Changes the text of a file of the project for the agent a person set, as a person who types in it does: worked out
    from the file as it is when its turn comes, and written as one command under a label of its own. A change that
    leaves the text as it was writes nothing. Answers whether anything was written. */
export function changeFileForAgent(
  workspace: Workspace,
  opened: Opened,
  call: Call,
  path: string,
  label: string,
  change: (text: string) => string,
): Promise<boolean> {
  return inTurn(opened, async () => {
    const { text: was, version, editable } = await fileForAgent(opened, path);
    if (!editable) {
      throw new Refused(READ_ONLY, `${path} cannot be changed here.`);
    }
    const now = change(was);
    const { step } = await saving(opened, path, version, now);
    if (step) {
      await carryOut(workspace, opened, call, label, [step, ...(await followed(workspace, opened, path, now))]);
    }
    return !!step;
  });
}
