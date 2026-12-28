/* A level of the hierarchy without what only its owner may see. */
import * as text from '../../files/text';
import type { UserSettings, View } from '../../../../platform/adp-file';
import type { DiskProject } from '../../project';
import { type Node, leadsToOwn, readOnly, readThrough } from '../../nodes';
import { userSettingsPath } from '../../../../disk/errors';
import { bytesAt, untouched } from '../../hierarchy/sheets';
import { USER_HEADER } from '../../../../disk/pairs-of';
import { readUserSettings, writeUserSettings } from '../../../../disk/write-settings';
import { Refused } from '../../../../storage/backend';
import type { Step } from '../../files/write';
import { wrapsFolder } from '../../../../storage/rules/names-and-paths';

/* the .user.adp of a level as it is on disk, or as one that is not there yet starts */
interface Own {
  path: string;
  bytes: Uint8Array | null;
  settings: UserSettings;
}
/* What only the owner of a project may see of a level. */
export async function ownOf(disk: DiskProject, node: Node): Promise<Own> {
  const path = userSettingsPath(node.path);
  untouched(disk, path);
  const bytes = await bytesAt(disk, path);
  if (!bytes) {
    return { path, bytes, settings: { header: [USER_HEADER], canvas: [] } };
  }
  const read = readUserSettings(Buffer.from(bytes).toString('utf8'));
  if ('error' in read) {
    throw new Refused('disabled', `${path} cannot be read. ${read.error}`);
  }
  return { path, bytes, settings: read.settings };
}
/* the step that writes a .user.adp, where what it holds is another than it held; one that would hold nothing is not
   made */
export function ownWritten(own: Own): Step[] {
  const { settings } = own;
  const now = writeUserSettings(settings);
  if (!own.bytes) {
    return settings.view || settings.showAllFiles !== undefined || settings.canvas.length
      ? [{ do: 'write', path: own.path, bytes: text.fresh(now), base: null }]
      : [];
  }
  const bytes = text.saved(own.bytes, now);
  return Buffer.compare(bytes, own.bytes) === 0
    ? []
    : [{ do: 'write', path: own.path, bytes, base: text.versionOf(own.bytes) }];
}
/* a level that has settings of its own: the project, or a folder that is an element */
export function withSettings(node: Node): Node {
  if (node.parent && !node.found.folder) {
    throw new Refused('invalid', `${node.found.name} is a file, and has no settings of its own.`);
  }
  return node;
}
/* refused where the canvas of a level is in files that are only read: of a link that follows a branch or a tag, and of
   what it brings */
export function canvasOwn(disk: DiskProject, node: Node): void {
  const link = readThrough(node.via) ?? (disk.isLink(node) && !leadsToOwn(node) ? node : undefined);
  if (link) {
    throw readOnly(link);
  }
}
/* An element that wraps the folder of its document (a .NET solution or project, a Node.js project) shows that folder's
   files under it where nobody said how it shows, as the pages draw it (modeOf of the IDE's model). A linked repository,
   and what is read through one, starts as Logical Structure all the same. */
const showsFiles = (disk: DiskProject, node: Node): boolean =>
  !!node.found.folder && !node.via && !disk.isLink(node) && wrapsFolder(disk.kind(node)?.storedFiles ?? []);
/* How a level shows by what everybody gets, by what it wraps, and by what the levels above it show as. Without what it
   wraps, a person who chose Logical Structure for a .NET project below a level that shows so kept nothing, and it
   went on showing its files. */
export function shownWithoutOwn(shared: View | undefined, node: Node, disk: DiskProject): View {
  if (shared) {
    return shared;
  }
  if (showsFiles(disk, node)) {
    return 'files';
  }
  for (let above = node.parent; above; above = above.parent) {
    const view = above.held?.user?.view ?? above.held?.settings.view ?? (showsFiles(disk, above) ? 'files' : undefined);
    if (view) {
      return view;
    }
  }
  return 'logical';
}
