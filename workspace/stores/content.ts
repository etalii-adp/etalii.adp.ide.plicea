/* Content, as the program answers it (research R8, R9): the text of an item's file and of the files beside the items,
   each with its version. A file that is not text, or is larger than what is opened, is answered with why it is not
   opened, and nothing of it is sent. Writing is the step after this one; a file an error touches is refused in the
   error's words already (FR-025). */
import { readFile, stat } from 'node:fs/promises';
import { Refused } from '../../src/storage/backend';
import type { Call } from '../../src/storage/backends/common/server/core';
import { disables, join } from '../../src/storage/disk/errors';
import { Content } from '../../src/storage/gen/adp/storage/v1/content_pb';
import { SETTINGS_FILE, USER_SETTINGS_FILE } from '../../src/storage/rules';
import { OUTSIDE, partsOf } from '../paths';
import type { DiskProject, Node } from '../project';
import * as text from '../text';
import type { Opened } from './opened';
import type { Workspace } from './shared';
import { nodeOf } from './solution';

/* a file as it is answered: its text and its version, or why it is not opened */
interface Answered {
  text: string;
  version: string;
  notText: string;
  readOnly: boolean;
}
const LEADS_OUT = 'It is a link in the file system that leads out of the project, and is not read.';

/* the file at a path from the project's root folder */
async function fileAt(disk: DiskProject, path: string): Promise<Answered> {
  const readOnly = !!disables(disk.errors(), path);
  let file: string;
  try {
    file = await disk.absolute(path);
  } catch (error) {
    /* a path that is written as a path of a project and leads out all the same goes through a link in the file
       system */
    if (!(error instanceof Refused) || error.code !== OUTSIDE) throw error;
    try {
      partsOf(path);
    } catch {
      throw error;
    }
    return { text: '', version: '', notText: LEADS_OUT, readOnly: true };
  }
  const about = await stat(file).catch(() => null);
  if (!about) throw new Refused('gone', `${path} is no longer there.`);
  if (about.isDirectory()) throw new Refused('invalid', `${path} is a folder.`);
  /* a file that is too large is not read to say so */
  if (text.tooLarge(about.size)) return { text: '', version: '', notText: text.TOO_LARGE, readOnly };
  const bytes = await readFile(file);
  const read = text.read(bytes);
  const version = text.versionOf(bytes);
  return 'notText' in read
    ? { text: '', version, notText: read.notText, readOnly }
    : { text: read.text, version, notText: '', readOnly };
}

/* where the document of an element is: its own file, or the first of the files its kind is kept as; none for a level,
   which has its settings and no document */
export function documentOf(disk: DiskProject, node: Node): string | undefined {
  if (!node.found.folder) return node.path;
  const first = disk.kind(node)?.storedFiles[0];
  return first ? join(node.path, first) : undefined;
}

export function serveContent(workspace: Workspace): void {
  const { server } = workspace;
  const opened = (request: { projectId: string }, call: Call): Promise<Opened> =>
    workspace.opened.of(call, request.projectId);

  server.on(
    Content.method.read,
    async (request, call) => {
      const { disk } = await opened(request, call);
      const node = await nodeOf(disk, request.itemId);
      const path = documentOf(disk, node);
      if (path === undefined) return { itemId: node.id, revision: 1 };
      return { itemId: node.id, revision: 1, ...(await fileAt(disk, path)) };
    },
    true,
  );

  server.on(
    Content.method.readFile,
    async (request, call) => {
      const { disk } = await opened(request, call);
      const owner = await nodeOf(disk, request.ownerId);
      if (!owner.found.folder) throw new Refused('invalid', `${owner.found.name} is a file, and holds none.`);
      const name = request.path.split('/').pop() ?? '';
      return {
        ...(await fileAt(disk, join(owner.path, request.path))),
        syntax: name === SETTINGS_FILE || name === USER_SETTINGS_FILE ? 'settings' : '',
      };
    },
    true,
  );

  /* nothing is written yet; a file an error touches says so in the error's own words */
  server.on(Content.method.write, async (request, call) => {
    const { disk } = await opened(request, call);
    const node = await nodeOf(disk, request.itemId);
    await disk.whole();
    const wrong = disables(disk.errors(), documentOf(disk, node) ?? join(node.path, SETTINGS_FILE));
    if (wrong) throw new Refused('disabled', wrong.message);
    throw new Refused('not-yet', 'This version of the program shows a project and does not change its files yet.');
  });
}
