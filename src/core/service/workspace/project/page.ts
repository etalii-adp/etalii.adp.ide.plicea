/* What is wrong with a web page (spec 099; project-format.md, section 12), which is three files of its folder: its
   page.html or its page.css is not there, is empty, is no text, is larger than what is opened or holds a conflict;
   its page.html ends inside something or has one id on two sections; or its .adp names a section its page.html
   does not hold. The first that is found is said, with the file it is in: that file is repaired as text. */
import { stat } from 'node:fs/promises';
import type { Stats } from 'node:fs';
import * as text from '../text';
import type { Kind } from '../../../storage/gen/adp/storage/v1/catalogue_pb';
import { type DiskError, conflictError, hasConflictMarkers, join } from '../../../disk/errors';
import type { FolderReader } from '../../../platform/disk';
import type { Settings } from '../../../platform/adp-file';
import { folderReaderOf } from '../../../loader/readers';
import { ignored } from '../../../log';
import { inSentence } from '../../../storage/rules/names-and-paths';
import { folderOf } from '../../common/project';
import type { Node } from '../nodes';

/* what reading a page asks of the project it is in */
interface PageProject {
  kind: (node: Node) => Kind | undefined;
  absolute: (path: string) => Promise<string>;
  readFilled: (file: string) => Promise<Uint8Array>;
}
interface PageFile {
  /* its name in the page's folder, where it is from the project's root, and where it is on the computer */
  name: string;
  path: string;
  file: string | undefined;
  /* what the system says of it; nothing where it is not there */
  about: Stats | null;
}
/* an element that is a page: how its kind is read, the names of its files, and its own .adp */
interface Page {
  node: Node;
  label: string;
  names: readonly string[];
  own: Settings;
  reader: FolderReader<unknown>;
}

function pageOf(project: PageProject, node: Node): Page | undefined {
  const kind = project.kind(node);
  const own = node.found.own;
  const form = kind && folderOf(kind);
  const reader = kind && folderReaderOf(kind.type);
  return form && reader && own ? { node, label: kind.label, names: form.files, own, reader } : undefined;
}
async function fileOf(project: PageProject, node: Node, name: string): Promise<PageFile> {
  const path = join(node.path, name);
  const file = await project.absolute(path).catch(ignored('workspace/project'));
  const about = file === undefined ? null : await stat(file).catch(() => null);
  return { name, path, file, about: about?.isFile() ? about : null };
}
const unread = (node: Node, path: string, why: string, asText = true): DiskError => ({
  code: 'unreadable-document',
  message: `${path} cannot be read. ${why}`,
  paths: [path],
  itemId: node.id,
  ...(asText ? { asText: true } : {}),
});

/* the text of one file of a page, or what is wrong with it */
async function textIn(
  project: PageProject,
  { node, label }: Page,
  { path, file, about }: PageFile,
): Promise<{ text: string } | { wrong: DiskError }> {
  if (!file || !about) {
    /* no file is there to open as text: the file is put back */
    return {
      wrong: {
        code: 'unreadable-document',
        message: `"${node.found.name}" is a ${inSentence(label)} and its file, ${path}, is not there.`,
        paths: [path],
        itemId: node.id,
      },
    };
  }
  if (text.tooLarge(about.size)) {
    return { wrong: unread(node, path, text.TOO_LARGE, false) };
  }
  /* a file of the page that is being written is read once it is filled (filled.ts) */
  const bytes = await project.readFilled(file).catch(() => null);
  const read = bytes ? text.read(bytes) : { notText: 'It is no longer there.' };
  if ('notText' in read) {
    return { wrong: unread(node, path, read.notText, false) };
  }
  if (hasConflictMarkers(read.text)) {
    return { wrong: conflictError(path, node.id) };
  }
  return read.text.trim() ? { text: read.text } : { wrong: unread(node, path, 'It is empty.') };
}
/* what is wrong in a page, file by file and then between them */
async function faultIn(project: PageProject, page: Page, files: readonly PageFile[]): Promise<DiskError | undefined> {
  const { node } = page;
  const texts: Array<[string, string]> = [];
  for (const file of files) {
    const read = await textIn(project, page, file);
    if ('wrong' in read) {
      return read.wrong;
    }
    texts.push([file.name, read.text]);
  }
  const read = page.reader.read(node.path, page.own, Object.fromEntries(texts));
  if ('unreadable' in read) {
    return unread(node, join(node.path, read.unreadable), read.why);
  }
  /* what is wrong between the files is put right in either: the line is taken out, or the section is put back */
  return 'error' in read
    ? {
        code: 'unreadable-document',
        message: read.error,
        paths: read.files.map(name => join(node.path, name)),
        itemId: node.id,
        asText: true,
      }
    : undefined;
}

/** Looks at an element that may be a web page for what is wrong with it, where one of its files is another by now. */
export async function checkPage(project: PageProject, node: Node): Promise<void> {
  if (node.out) {
    return;
  }
  const page = pageOf(project, node);
  if (!page) {
    /* what was a page and is none now, as when its own .adp cannot be read, has nothing wrong as a page */
    if (node.seen !== undefined) {
      node.wrong = undefined;
    }
    node.seen = undefined;
    return;
  }
  const files = await Promise.all(page.names.map(name => fileOf(project, node, name)));
  /* the page is looked at again when one of its two files is another, or its .adp says another thing of it */
  const seen = [
    ...files.map(({ about }) => (about ? `${about.size}/${about.mtimeMs}` : '')),
    JSON.stringify(page.own.sections ?? []),
  ].join(' ');
  if (seen === node.seen) {
    return;
  }
  node.seen = seen;
  node.wrong = undefined;
  node.wrong = await faultIn(project, page, files);
}
