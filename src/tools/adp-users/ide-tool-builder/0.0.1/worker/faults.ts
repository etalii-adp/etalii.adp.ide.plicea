/* How a file of a tool is read as the tool does, and what is wrong with it by the tool's own code. */
import type { DiskForm } from '../../../../../core/platform/disk';
import type { ToolKind, ToolShared } from '../../../../../core/platform/kind';
import type { Finding, ToolService } from '../../../../../core/platform/service/statement';
import type { Tree } from './plicea';

/** What runs the files of the tool: a file by its path, and what it exports. */
interface Takes {
  readonly take: (path: string) => Readonly<Record<string, unknown>>;
}
const IDENTITY = { header: [], id: '0000000000000000000000001', name: 'Tried', kind: '' };

/* How the files of a tool are read and written: an .adp says first what identifies it, and a file with an ending of its
   own holds the document alone. */
export function fileOf(
  form: DiskForm<unknown>,
  kind: ToolKind | undefined,
  version: string,
): { read: (text: string) => unknown; write: (document: unknown) => string } {
  const { text } = form;
  if (text && !isAdp(kind)) {
    return { read: text.read, write: document => text.write(document) };
  }
  const identity = { ...IDENTITY, kind: kind ? `adp/${kind.called}@${version}` : '' };
  return {
    read: written => {
      const read = form.read(written);
      if ('error' in read) {
        throw new Error(read.error);
      }
      return read.document;
    },
    write: document => form.write(identity, document),
  };
}
const isAdp = (kind: ToolKind | undefined): boolean =>
  [kind?.stored ?? ''].flat().some(one => one === '.adp' || one.endsWith('.adp'));

/** What a file of the tool exports under a name, or nothing where there is no such file. */
export const partOf = (running: Takes, tree: Tree, file: string, name: string): unknown =>
  tree.has(`${tree.folder}/${file}`) ? running.take(`${tree.folder}/${file}`)[name] : undefined;

/** What a tool says of a file of it: what keeps it from reading the file, and what its checks find in it. */
export async function fileFaults(
  running: Takes,
  tree: Tree,
  version: string,
  name: string,
  text: string,
): Promise<string[]> {
  const part = (file: string, member: string): unknown => partOf(running, tree, file, member);
  const kind = (part('tool.ts', 'tool') as ToolShared | undefined)?.kind;
  const form = part('disk/disk.ts', 'form') as DiskForm<unknown> | undefined;
  const document = form ? fileOf(form, kind, version).read(text) : undefined;
  const fault = (part('client/reads.ts', 'reads') as ((document: unknown) => string | undefined) | undefined)?.(
    document ?? text,
  );
  if (fault) {
    return [fault];
  }
  const checks = (part('service/service.ts', 'tool') as ToolService | undefined)?.checks;
  const found = checks ? await checks({ text, name, ...(document === undefined ? {} : { document }) }) : [];
  return found.map(said);
}
/** What a check found, in words. */
export const said = (one: string | Finding): string =>
  typeof one === 'string' ? one : `${one.line ? `line ${one.line}: ` : ''}${one.message}`;
