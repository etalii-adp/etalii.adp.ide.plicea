/* A repository that holds the files of one folder only, as git has it with a partial clone and a sparse checkout
   (etalii.adp spec 105, FR-008, research R4): the commit and every folder's tree are there, so it is the published
   version under its own id, and of the files only those of that folder. A file outside it is in the index with git's
   own mark that it is not laid out (skip-worktree), and is in no list of changes. */
import git from 'isomorphic-git';
import { decoder, encoder, type Bytes, type RunnerFs } from '../file-system';
import { ignored } from '../../../log';
import type { BrowserGitSettings } from '../repository';

const patterns = (gitdir: string): string => `${gitdir}/info/sparse-checkout`;

/** Whether a path is outside the folder a repository holds the files of; nothing is, where it holds all of them. */
export type Outside = (path: string) => boolean;
/** The folder a repository holds the files of, or nothing where it holds every file. */
export async function folderHeld(fs: RunnerFs, gitdir: string): Promise<string | undefined> {
  const read = await fs.promises.readFile(patterns(gitdir), 'utf8').catch(ignored('git/browser/part'));
  return /^\/(.+)\/$/m.exec(String(read ?? ''))?.[1];
}
/** Which paths of a repository are outside the folder it holds the files of. */
export async function outsideOf(fs: RunnerFs, gitdir: string): Promise<Outside> {
  const folder = await folderHeld(fs, gitdir);
  return path => folder !== undefined && !path.startsWith(`${folder}/`);
}
/** Says of a repository that it holds the files of one folder, in the words git itself reads. */
export async function holdOnly(fs: RunnerFs, dir: string, folder: string): Promise<void> {
  await fs.promises.mkdir(`${dir}/.git/info`, { recursive: true });
  await fs.promises.writeFile(patterns(`${dir}/.git`), `/${folder}/\n`);
  for (const [path, value] of [
    ['core.sparseCheckout', true],
    ['core.sparseCheckoutCone', false],
    ['remote.origin.promisor', true],
    ['remote.origin.partialclonefilter', 'blob:none'],
  ] as const) {
    await git.setConfig({ fs, dir, path, value });
  }
}

/** Where objects are asked for. */
export interface Asked {
  http: NonNullable<BrowserGitSettings['http']>;
  /** the address of the repository, or of the relay to it */
  url: string;
  headers?: Record<string, string> | undefined;
}
/** What is asked for: objects by their ids. */
export interface Wanted {
  wants: readonly string[];
  /** the commits that are here, whose folders need not come again */
  haves?: readonly string[];
  /** a commit without the commits before it and without the files in it: its folders alone */
  foldersOnly?: boolean;
}

const line = (text: string): string => (text.length + 5).toString(16).padStart(4, '0') + text + '\n';
/* One request of git's protocol version 2, which isomorphic-git does not speak: version 0, which it does, takes the id
   of a commit but not that of a file. */
function requestOf({ wants, haves = [], foldersOnly }: Wanted): Bytes {
  return encoder.encode(
    [
      line('command=fetch'),
      '0001',
      line('ofs-delta'),
      line('no-progress'),
      ...(foldersOnly ? [line('deepen 1'), line('filter blob:none')] : []),
      ...haves.flatMap(oid => [line(`shallow ${oid}`), line(`have ${oid}`)]),
      ...wants.map(oid => line(`want ${oid}`)),
      line('done'),
      '0000',
    ].join(''),
  );
}
const joined = (parts: readonly Bytes[]): Bytes => {
  const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
};
/* the pack in an answer: the lines after "packfile", each with the channel it is on (1 the pack, 3 a refusal) */
function packIn(answer: Bytes): Bytes {
  const pack: Bytes[] = [];
  let inPack = false;
  for (let at = 0; at < answer.length;) {
    const length = Number.parseInt(decoder.decode(answer.subarray(at, at + 4)), 16);
    if (!(length >= 0) || at + length > answer.length) {
      throw new Error('The answer of the repository broke off.');
    }
    if (length < 4) {
      if (length === 0 && inPack) {
        return joined(pack);
      }
      at += 4;
      continue;
    }
    const said = answer.subarray(at + 4, at + length);
    at += length;
    if (inPack && said[0] === 1) {
      pack.push(said.subarray(1));
    } else if (inPack && said[0] === 2) {
      continue;
    } else {
      const words = decoder.decode(said[0] === 3 ? said.subarray(1) : said).trim();
      if (inPack || words.startsWith('ERR ')) {
        throw new Error(`The repository refused: ${words.replace(/^ERR /, '')}`);
      }
      inPack = words === 'packfile';
    }
  }
  throw new Error('The answer of the repository broke off.');
}

/** Fetches objects by their ids into the repository in `dir`; nothing refers to them yet. */
export async function fetchObjects(fs: RunnerFs, dir: string, asked: Asked, wanted: Wanted): Promise<void> {
  const answer = await asked.http.request({
    url: `${asked.url}/git-upload-pack`,
    method: 'POST',
    headers: {
      'content-type': 'application/x-git-upload-pack-request',
      accept: 'application/x-git-upload-pack-result',
      'git-protocol': 'version=2',
      ...asked.headers,
    },
    body: (async function* () {
      await Promise.resolve();
      yield requestOf(wanted);
    })(),
  });
  const parts: Bytes[] = [];
  for await (const part of answer.body ?? []) {
    parts.push(part);
  }
  const bytes = joined(parts);
  if (answer.statusCode !== 200) {
    throw new git.Errors.HttpError(answer.statusCode, answer.statusMessage, decoder.decode(bytes));
  }
  const pack = packIn(bytes);
  /* a pack names itself by the checksum at its end, and says in its head how many objects it has */
  if (new DataView(pack.buffer, pack.byteOffset).getUint32(8) === 0) {
    return;
  }
  const name = [...pack.subarray(-20)].map(byte => byte.toString(16).padStart(2, '0')).join('');
  const filepath = `.git/objects/pack/pack-${name}.pack`;
  await fs.promises.mkdir(`${dir}/.git/objects/pack`, { recursive: true });
  await fs.promises.writeFile(`${dir}/${filepath}`, pack);
  /* git's word for a pack that may name objects the remote has and this repository has not */
  await fs.promises.writeFile(`${dir}/${filepath.replace(/pack$/, 'promisor')}`, '');
  await git.indexPack({ fs, dir, filepath });
}
