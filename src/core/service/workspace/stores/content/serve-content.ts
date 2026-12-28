/* Answers what a page asks of the documents and files of a project. */
import type { DiskProject } from '../../project';
import { type Node, READ_ONLY } from '../../nodes';
import {
  SAVED_MOST,
  bytesBeside,
  documentOf,
  fileAt,
  folderAt,
  folderOfDocument,
  freeName,
  fromText,
  savedAt,
  shownWords,
} from '../content';
import { Refused } from '../../../../storage/backend';
import { folderOf } from '../../../common/project';
import type { Workspace } from '../shared';
import type { Call } from '../../../common/core';
import type { Opened } from '../opened';
import { Content } from '../../../../storage/gen/adp/storage/v1/content_pb';
import { nodeOf } from '../node-of';
import { SHOWN_WORDS } from '../catalogue';
import { join } from '../../../../disk/errors';
import { SETTINGS_FILE, USER_SETTINGS_FILE } from '../../../../storage/rules/names-and-paths';
import { ignoredOf } from '../../ignored';
import { PICTURE_MOST, besideAddress, pictureOf, picturePath } from '../../../../storage/pictures';
import { OUTSIDE } from '../../paths';
import { stat } from 'node:fs/promises';
import { readBytes } from '../../../../files';
import { carryOut, inTurn } from '../history';
import { refusedIn } from '../../../../disk/names';
import { nth, present } from '../../../../platform/present';
import { followed, save, saveFolder, saving } from './saving';

/* where the document of an item is written by its tool, whether it is written as a tool writes, and whether it is the bytes
   of its file */
export function writtenTo(disk: DiskProject, node: Node): { path: string; byTool: boolean; binary: boolean } {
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
        const { baseVersion, text: now } = nth(request.documents, at);
        saved.push(await saving(project, path, baseVersion, now, byTool, beside, binary));
      }
      const steps = saved.flatMap(one => (one.step ? [one.step] : []));
      const paths = files.map(one => one.path);
      for (const [at, { path }] of files.entries()) {
        if (nth(saved, at).step && !nth(files, at).binary) {
          steps.push(...(await followed(workspace, project, path, nth(request.documents, at).text, paths)));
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
