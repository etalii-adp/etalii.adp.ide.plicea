/* The examples in a real workspace: the New Project wizard offers them as the showcase does, and a copy of one is the
   files of the example, written into the folder that was named, as any new project is. The files are those of the
   module of the example that the build wrote (src/service/backends/_example/gen/examples/), which the program loads
   only when the wizard is opened; the showcase loads the same modules. Nothing here writes a file. */
import { exampleSeed } from '../backends/_example';
import { examplesIn } from '../backends/_example/load';
import { data } from '../backends/_example/gen/data';
import { exampleInfo } from '../backends/common/server/create';
import type { Example } from '../backends/common/server/seed';
import { Refused } from '../../storage/backend';
import { readSettings, writeSettings } from '../disk/settings';
import type { ProjectExample } from '../../storage/gen/adp/storage/v1/catalogue_pb';
import { SETTINGS_FILE, slug } from '../../storage/rules';

/* what a link of an example that leads into the repository it is in names its root from: the folder of the examples */
const IN_REPOSITORY = data.workspace.examples.inRepository;

/* the examples, as the seed of the showcase has them */
const examples = async (): Promise<Example[]> => (await exampleSeed()).examples;

/* the examples as the wizard offers them */
export const exampleOffers = async (): Promise<ProjectExample[]> => (await examples()).map(exampleInfo);

/* what a copy of an example is: its files, by their path from the folder it is written into, and the project's root
   folder among them, where that is not the folder itself; and the branch the example is on */
export interface Copy {
  /* a picture's bytes, and every other file's text */
  files: Map<string, string | Uint8Array>;
  root: string;
  branch: string;
}

/* An .adp of a copy with what it says changed: the name of the root, and each link into the repository the example is
   in led to where the copy has what it leads to. Such a link follows no branch: it is read as the folder is checked
   out, since a new repository has no commit and no branch to follow yet. */
function adapted(text: string, named: string | undefined, linkRoot: (root: string) => string): string {
  const read = readSettings(text);
  if ('error' in read) return text;
  const { settings } = read;
  const link = settings.link;
  const linked = link?.repository === '.' && !!link.root?.startsWith(IN_REPOSITORY + '/');
  if (named === undefined && !linked) return text;
  if (named !== undefined) settings.name = named;
  if (link && linked) {
    settings.link = { repository: link.repository, root: linkRoot(link.root!.slice(IN_REPOSITORY.length + 1)) };
  }
  return writeSettings(settings);
}

/* The files of a copy of an example, under the name it was given. inRepository is the folder the copy is written into,
   from the root of the repository it is in, with / between its folders; empty where it is a repository of its own.

   An example that links folders of its own repository, as Atlas Platform links the components it uses, is written with
   them: the folder holds the project in a folder of the project's name, and beside it the folders its links lead to,
   as the examples are beside each other. A link may not lead into the project's own root folder, so they cannot be in
   it. An example without such links is the folder itself. */
export async function exampleCopy(exampleId: string, name: string, inRepository: string): Promise<Copy> {
  const example = (await examples()).find(one => one.id === exampleId);
  if (!example) throw new Refused('invalid', 'That example is not here.');
  const { files, pictures = {} } = await examplesIn([example.folder]);
  const own = example.folder + '/';
  const linksOut = Object.keys(files).some(path => !path.startsWith(own));
  const root = linksOut ? slug(name) || example.folder : '';
  const under = (path: string): string => (root ? root + '/' + path : path);
  const linkRoot = (path: string): string => (inRepository ? inRepository + '/' : '') + path;
  const copy = new Map<string, string | Uint8Array>();
  for (const [path, text] of Object.entries(files)) {
    const at = path.startsWith(own) ? under(path.slice(own.length)) : path;
    const isSettings = at.split('/').pop() === SETTINGS_FILE;
    copy.set(at, isSettings ? adapted(text, at === under(SETTINGS_FILE) ? name : undefined, linkRoot) : text);
  }
  /* a picture of the example is written as the bytes it is (spec 107) */
  for (const [path, base64] of Object.entries(pictures)) {
    const at = path.startsWith(own) ? under(path.slice(own.length)) : path;
    copy.set(
      at,
      Uint8Array.from(atob(base64), character => character.charCodeAt(0)),
    );
  }
  return { files: copy, root, branch: example.opened().git?.roots?.[0]?.branch || 'main' };
}
