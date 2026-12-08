/* What the program asks git of a repository beside the git views (a link's clone, a new project, a clone from an
   address, the data folder of the administration portal): each a row of the table (run.ts), run and read here, so
   that what git writes is read in this folder and nowhere else. Whoever asks is handed what git said as what it is:
   a commit, the branches and tags, the remotes, or nothing. */
import { runGit } from './run';
import { parseRefs, parseRemotes, type RefRead } from './status';

/* the commit that is checked out; refused where there is none */
export const headCommit = async (tree: string): Promise<string> =>
  (await runGit(tree, 'log', 1, 0, 'HEAD', '')).out.split('\x1f', 1)[0];

/* the branches and the tags of a repository, with what each follows */
export const refsOf = async (repository: string): Promise<RefRead[]> =>
  parseRefs((await runGit(repository, 'refs')).out);

/* the names of its remotes, and each with the addresses it is fetched from and pushed to */
export const remoteNames = async (repository: string): Promise<string[]> =>
  (await runGit(repository, 'remotes')).out.split('\n').filter(Boolean);
export const remoteAddresses = async (repository: string): Promise<{ name: string; address: string }[]> =>
  parseRemotes((await runGit(repository, 'remotesWithAddresses')).out).map(({ name, address }) => ({ name, address }));

/* whether git takes a name as that of a branch */
export const branchNameTaken = async (within: string, name: string): Promise<boolean> =>
  (await runGit(within, 'checkName', name)).code === 0;

/* a new repository in a folder, with its first branch named */
export const init = async (folder: string, branch: string): Promise<void> => {
  await runGit(folder, 'init', branch);
};
export const addRemoteTo = async (repository: string, name: string, address: string): Promise<void> => {
  await runGit(repository, 'remoteAdd', name, address);
};
/* a repository cloned from an address into a folder, with a branch or a tag of it checked out where one is named */
export const clone = async (within: string, from: string, into: string, at = ''): Promise<void> => {
  await runGit(within, 'clone', from, into, at);
};

/* what a link reads a repository through: a clone with nothing checked out, what its remote has now, a tree of it at
   a branch, a tag or a commit, and that tree at another */
export const cloneBare = async (within: string, from: string, into: string): Promise<void> => {
  await runGit(within, 'cloneBare', from, into);
};
export const fetchAll = async (repository: string): Promise<void> => {
  await runGit(repository, 'fetch', '');
};
export const addTree = async (repository: string, into: string, at: string): Promise<void> => {
  await runGit(repository, 'worktree', into, at);
};
export const switchTreeTo = async (tree: string, at: string): Promise<void> => {
  await runGit(tree, 'switchDetached', at);
};

/* files the program wrote itself, committed in a name it is given: the message is in a file of the program's own */
export const commitOwn = async (
  repository: string,
  messageFile: string,
  name: string,
  email: string,
  paths: readonly string[],
): Promise<void> => {
  await runGit(repository, 'add', paths);
  await runGit(repository, 'commitAs', messageFile, name, email, paths);
};
