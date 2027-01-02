/* The examples in a real workspace (etalii.adp spec 109, T029, FR-012): the New Project wizard offers them, and a
   copy of one is the files of the example, written into the folder that was named, as any new project is. The files
   are those of the examples' working tree: the folder examples/ of the repository a worker has in its file system,
   the same folder inside the example archive the build put in the program, or examples/ of a clone where the program
   runs unbuilt. examples/examples.yaml says which folders are offered and what the wizard shows of each. Nothing
   here writes a file. */
import { create } from '@bufbuild/protobuf';
import { parse } from 'yaml';
import { Refused } from '../../storage/backend';
import { pictureType } from '../../storage';
import { readSettings, writeSettings } from '../../disk/write-settings';
import { ProjectExampleSchema, type ProjectExample } from '../../storage/gen/adp/storage/v1/catalogue_pb';
import { SETTINGS_FILE, slug } from '../../storage/rules/names-and-paths';
import { unpack } from '../examples-archive';
import type { RunnerFs } from '../../git/browser/file-system';
import { leading, nth, perhaps, present } from '../../platform/present';
import { read } from './files/text';
import { knownAs } from '../../platform/fields';
import { readBytes, readdir, readText } from '../../files';

/** The files of the examples, each by its path from their folder, read when the wizard first asks. */
export type ExampleSource = () => Promise<Map<string, Uint8Array>>;

/** The examples in a folder of the file system: a clone's examples/, or the worker's. */
export function examplesInFolder(folder: string): ExampleSource {
  return async () => {
    const files = new Map<string, Uint8Array>();
    const top = folder.replace(/(?<![\\/])[\\/]+$/, '');
    /* a worker that started on nothing has no examples */
    const entries = await readdir(top, { recursive: true, withFileTypes: true }).catch((error: unknown) => {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return [];
      }
      throw error;
    });
    for (const entry of entries) {
      if (entry.isFile()) {
        const path = `${entry.parentPath}/${entry.name}`.replaceAll('\\', '/');
        const read = await readBytes(path);
        files.set(path.slice(top.length + 1), typeof read === 'string' ? new TextEncoder().encode(read) : read);
      }
    }
    return files;
  };
}

/** The examples in the example archive, where their folder is `folder` in it. */
export function examplesInArchive(archive: Uint8Array, folder: string): ExampleSource {
  return async () => {
    const files = new Map<string, Uint8Array>();
    const under = folder.replace(/(?<!\/)\/+$/, '') + '/';
    await unpack(
      archive,
      knownAs<RunnerFs>({
        promises: {
          mkdir: () => Promise.resolve(),
          writeFile: (path: string, data: Uint8Array) => {
            if (path.startsWith(under)) {
              files.set(path.slice(under.length), data);
            }
            return Promise.resolve();
          },
        },
      }),
    );
    return files;
  };
}

let source: ExampleSource = examplesInFolder('examples');
let loading: Promise<Map<string, Uint8Array>> | undefined;
/** Says where the examples are; the program says it once, when it starts. */
export function useExamples(from: ExampleSource): void {
  source = from;
  loading = undefined;
}
/** Has the examples read again when they are next asked for: their files were brought to another version. */
export function examplesChanged(): void {
  loading = undefined;
}
const all = (): Promise<Map<string, Uint8Array>> =>
  (loading ??= source().catch((error: unknown) => {
    loading = undefined;
    throw error;
  }));
const textOf = (bytes: Uint8Array): string => new TextDecoder().decode(bytes).replace(/\r\n/g, '\n');

/* what examples/examples.yaml says */
interface Listed {
  inRepository: string;
  examples: Array<{
    id: string;
    folder: string;
    about: string;
    icon: string;
    field?: string;
    parts: string[];
    summary: string;
    branch: string;
    repositories?: string[];
  }>;
}
const LIST = 'examples.yaml';
async function listed(): Promise<{ files: Map<string, Uint8Array>; list: Listed }> {
  const files = await all();
  const text = files.get(LIST);
  if (!text) {
    return { files, list: { inRepository: 'examples', examples: [] } };
  }
  const list = parse(textOf(text)) as Listed;
  return { files, list: { inRepository: list.inRepository || 'examples', examples: perhaps(list.examples) ?? [] } };
}
/** The folders of the examples that `folder` holds, in the order its examples.yaml names them; none where it has no
    such list. The online version opens one of them and holds the others beside it. */
export async function exampleFolders(folder: string): Promise<string[]> {
  const text = await readText(`${folder}/${LIST}`).catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return undefined;
    }
    throw error;
  });
  const list = text === undefined ? undefined : (parse(text) as Partial<Listed> | null);
  return (perhaps(list?.examples) ?? []).map(example => example.folder);
}
/* the name the project of a folder has */
function nameOf(files: Map<string, Uint8Array>, folder: string): string {
  const settings = files.get(`${folder}/${SETTINGS_FILE}`);
  const found = settings ? readSettings(textOf(settings)) : undefined;
  return found && !('error' in found) ? (perhaps(found.settings.name) ?? folder) : folder;
}

/* the examples as the wizard offers them; one whose folder is not there is not offered */
export async function exampleOffers(): Promise<ProjectExample[]> {
  const { files, list } = await listed();
  return list.examples
    .filter(example => files.has(`${example.folder}/${SETTINGS_FILE}`))
    .map(example =>
      create(ProjectExampleSchema, {
        id: example.id,
        name: nameOf(files, example.folder),
        about: example.about,
        icon: example.icon,
        parts: example.parts,
        branch: example.branch,
        summary: example.summary,
        field: example.field ?? '',
      }),
    );
}

/* the folder of the examples a link of an example leads into, where it leads into the repository the example is in */
function leadOf(text: string, inRepository: string): string | undefined {
  const found = readSettings(text);
  if ('error' in found) {
    return undefined;
  }
  const link = found.settings.link;
  if (link?.repository !== '.' || !link.root?.startsWith(inRepository + '/')) {
    return undefined;
  }
  return link.root.slice(inRepository.length + 1).split('/')[0];
}
/* a folder of the examples and every folder its links lead into, through the links of those as well */
function withLeads(files: Map<string, Uint8Array>, folder: string, inRepository: string): Set<string> {
  const folders = new Set<string>();
  const add = (one: string): void => {
    if (folders.has(one)) {
      return;
    }
    folders.add(one);
    for (const [path, bytes] of files) {
      if (path.startsWith(one + '/') && path.split('/').pop() === SETTINGS_FILE) {
        const lead = leadOf(textOf(bytes), inRepository);
        if (lead) {
          add(lead);
        }
      }
    }
  };
  add(folder);
  return folders;
}

/* the bytes of a picture and of any other file that is no text, and every other file's text, each by its path */
type Files = Map<string, string | Uint8Array>;
/* what a copy of an example is: its files, by their path from the folder it is written into, and the project's root
   folder among them, where that is not the folder itself; the branch the example is on; and the repositories that are
   made beside it, each a folder of its own with its files */
export interface Copy {
  files: Files;
  root: string;
  branch: string;
  beside: Array<{ folder: string; files: Files }>;
}

/* An .adp of a copy with what it says changed: the name of the root, and each link into the repository the example is
   in led to where the copy has what it leads to. Such a link follows no branch: it is read as the folder is checked
   out, since a new repository has no commit and no branch to follow yet. */
function adapted(
  text: string,
  named: string | undefined,
  linkTo: (root: string) => { repository: string; root?: string },
  inRepository: string,
): string {
  const read = readSettings(text);
  if ('error' in read) {
    return text;
  }
  const { settings } = read;
  const link = settings.link;
  const linked = link?.repository === '.' && !!link.root?.startsWith(inRepository + '/');
  if (named === undefined && !linked) {
    return text;
  }
  if (named !== undefined) {
    settings.name = named;
  }
  if (link && linked) {
    settings.link = linkTo(present(link.root, 'link.root').slice(inRepository.length + 1));
  }
  return writeSettings(settings);
}

/* The files of a copy of an example, under the name it was given. inRepository is the folder the copy is written into,
   from the root of the repository it is in, with / between its folders; empty where it is a repository of its own.

   An example that links folders of its own repository, as Atlas Platform links the components it uses, is written with
   them: the folder holds the project in a folder of the project's name, and beside it the folders its links lead to,
   as the examples are beside each other. A link may not lead into the project's own root folder, so they cannot be in
   it. An example without such links is the folder itself.

   The folders examples.yaml names as repositories of the example, as the applications of Atlas Platform, are each a
   repository of its own beside the project's, which its link names by the way there (Peter, 2026-12-23): `placed` says
   which folder each gets there. Where the project is made in a repository that is there already, and so nothing is
   placed, they are in that one, as what else its links lead to. */
export async function exampleCopy(
  exampleId: string,
  name: string,
  inRepository: string,
  placed?: (folder: string) => Promise<string>,
): Promise<Copy> {
  const { files: every, list } = await listed();
  const example = list.examples.find(one => one.id === exampleId);
  if (!example || !every.has(`${example.folder}/${SETTINGS_FILE}`)) {
    throw new Refused('invalid', 'That example is not here.');
  }
  const folders = withLeads(every, example.folder, list.inRepository);
  const own = example.folder + '/';
  const apart = new Map<string, { folder: string; files: Files }>();
  for (const one of placed ? (example.repositories ?? []) : []) {
    if (folders.has(one)) {
      apart.set(one, { folder: await present(placed, 'placed')(one), files: new Map() });
    }
  }
  const linksOut = folders.size - apart.size > 1;
  const root = linksOut ? slug(name) || example.folder : '';
  const under = (path: string): string => (root ? root + '/' + path : path);
  const linkTo = (path: string): { repository: string; root?: string } => {
    const [first, ...rest] = leading(path.split('/'), 1);
    const beside = apart.get(first);
    return beside
      ? { repository: `../${beside.folder}`, ...(rest.length ? { root: rest.join('/') } : {}) }
      : { repository: '.', root: (inRepository ? inRepository + '/' : '') + path };
  };
  const copy: Files = new Map();
  for (const [path, bytes] of every) {
    if (!folders.has(nth(path.split('/'), 0)) || !path.includes('/')) {
      continue;
    }
    const beside = apart.get(nth(path.split('/'), 0));
    const into = beside?.files ?? copy;
    const at = beside ? path.slice(path.indexOf('/') + 1) : path.startsWith(own) ? under(path.slice(own.length)) : path;
    /* a picture of the example is written as the bytes it is (spec 107), and so is every other file that is no text:
       a PDF file read as text and written again opens with blank pages */
    if (pictureType(bytes) || 'notText' in read(bytes, path)) {
      into.set(at, bytes);
      continue;
    }
    const text = textOf(bytes);
    const isSettings = at.split('/').pop() === SETTINGS_FILE;
    const isRoot = !beside && at === under(SETTINGS_FILE);
    into.set(at, isSettings ? adapted(text, isRoot ? name : undefined, linkTo, list.inRepository) : text);
  }
  return { files: copy, root, branch: example.branch || 'main', beside: [...apart.values()] };
}
