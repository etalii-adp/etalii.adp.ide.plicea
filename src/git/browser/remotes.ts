/* The remotes of a repository, and what reaches one: a fetch and a clone of the published repository through the
   relay, a visitor's push of their own, and a repository of this browser cloned and fetched from its folder. */
import { ignored as letGo } from '../../log';
import { hosting } from '../../service/backends/_example/gen/hosting';
import type { Bytes } from './file-system';
import { refuse, NOT_HERE, SENDS_NOTHING, type Answering, type Repository } from './repository';
import git from 'isomorphic-git';

export function remotes(r: Repository): Answering {
  const { settings, fs, cache, at, shallowOf, commitNamed } = r;

  const hasRemote = async (dir: string, name: string): Promise<boolean> =>
    (await git.listRemotes({ ...at(dir) })).some(one => one.remote === name);
  /* the clone of the published examples: where it goes stays as the showcase made it (spec 106, FR-019) */
  const examplesClone = async (dir: string): Promise<boolean> =>
    (await git.listRemotes({ ...at(dir) })).some(one => one.url === settings.address);

  /* the showcase takes only an https:// address of a listed hosting service for a visitor's remote (FR-016) */
  const SHOWCASE_ONLY = `The showcase pushes over HTTPS to ${hosting.map(one => one.name).join(', ')} only.`;
  const serviceOf = (address: string) => {
    const parsed = /^https:\/\/([^/@:]+)(\/[^?#]+)$/i.exec(address);
    const host = parsed?.[1].toLowerCase();
    const service = host && hosting.find(one => new URL(one.address.replace(/\{\w+\}/g, 'x')).host === host);
    return parsed && service ? { host: host as string, path: parsed[2], service } : undefined;
  };
  const showcaseAddress = (address: string): void => {
    if (settings.credentials && !serviceOf(address)) refuse(`${SHOWCASE_ONLY} ${address} is not one of them.`, 1);
  };
  /* A visitor's push of their own repository (spec 106, FR-020): through the relay's second passage, with the token
     given for this push or the one this browser remembers for the repository. The examples' clone sends nothing
     (FR-019). A refusal of the service forgets the token and says what the service said. */
  const pushOwn = async (
    dir: string,
    to: string,
    branch: string,
    as: string,
    force: boolean,
    follow: boolean,
  ): Promise<void> => {
    if (await examplesClone(dir)) return refuse(SENDS_NOTHING, 1);
    const address = await git.getConfig({ ...at(dir), path: `remote.${to}.url` });
    if (typeof address !== 'string')
      return refuse(
        `fatal: '${to}' does not appear to be a git repository\nfatal: Could not read from remote repository.`,
      );
    const reached = serviceOf(address);
    if (!reached || !settings.relay || !settings.http || !settings.credentials)
      return refuse(`${SHOWCASE_ONLY} ${address} is not one of them.`, 1);
    const { service } = reached;
    const credentials = settings.credentials;
    const token = await credentials.forPush(address);
    if (!token)
      return refuse(
        `A token is needed to push to ${service.name}: none was given, and this browser remembers none for ${address}.`,
        1,
      );
    let refusedAuth = false;
    try {
      const pushed = await git.push({
        ...at(dir),
        http: settings.http,
        url: `${settings.relay}/${reached.host}${reached.path}`,
        remote: to,
        ref: branch,
        remoteRef: as,
        force,
        headers: settings.headers,
        onAuth: () => ({ username: service.username, password: token }),
        onAuthFailure: () => {
          refusedAuth = true;
          return { cancel: true };
        },
      });
      if (!pushed.ok) {
        const why = Object.values(pushed.refs ?? {}).find(one => !one.ok)?.error ?? 'the remote refused the push';
        return refuse(
          `! [remote rejected] ${branch} -> ${as} (${why})\nerror: failed to push some refs to '${address}'`,
          1,
        );
      }
    } catch (error) {
      if (refusedAuth || (error as { data?: { statusCode?: number } }).data?.statusCode === 401) {
        await credentials.refused(address);
        return refuse(
          `${service.name} refused the token: Authentication failed for '${address}'. It is not kept.`,
          128,
        );
      }
      const data = (error as { data?: { statusCode?: number; response?: string } }).data;
      const said = data?.response?.trim() || (error as Error).message;
      return refuse(`fatal: unable to access '${address}': ${said}`, 128);
    } finally {
      credentials.done();
    }
    const oid = await git.resolveRef({ ...at(dir), ref: `refs/heads/${branch}` });
    await git.writeRef({ ...at(dir), ref: `refs/remotes/${to}/${as}`, value: oid, force: true });
    if (follow) {
      await git.setConfig({ ...at(dir), path: `branch.${branch}.remote`, value: to });
      await git.setConfig({ ...at(dir), path: `branch.${branch}.merge`, value: `refs/heads/${as}` });
    }
  };

  /* ---- a repository of this browser, cloned and fetched from its folder (the links of a project to its own
     repository, research R2) ---- */

  /* whether a folder holds a repository of its own */
  const isRepository = (folder: string) =>
    fs.promises.stat(`${folder}/.git`).then(
      stats => stats.isDirectory(),
      () => false,
    );
  /* every file below `from` that is not below `to` yet, copied there: git's objects never change once written */
  const copyMissing = async (from: string, to: string): Promise<void> => {
    await fs.promises.mkdir(to, { recursive: true }).catch(letGo('git/browser'));
    for (const name of await fs.promises.readdir(from)) {
      const [source, target] = [`${from}/${name}`, `${to}/${name}`];
      if ((await fs.promises.stat(source)).isDirectory()) await copyMissing(source, target);
      else if (
        !(await fs.promises.lstat(target).then(
          () => true,
          () => false,
        ))
      )
        await fs.promises.writeFile(target, (await fs.promises.readFile(source)) as Bytes);
    }
  };
  /* what `git fetch` of a folder of this browser does: its objects, and its branches as the remote's */
  const fetchFolder = async (dir: string, from: string, remote: string): Promise<void> => {
    await copyMissing(`${from}/.git/objects`, `${dir}/.git/objects`);
    const shallow = (await fs.promises.readFile(`${from}/.git/shallow`, 'utf8').catch(() => '')) as string;
    if (shallow) {
      const known = await shallowOf(dir);
      for (const oid of shallow.split('\n').filter(Boolean)) known.add(oid);
      await fs.promises.writeFile(`${dir}/.git/shallow`, [...known].join('\n') + '\n');
    }
    const theirs = new Map<string, string>();
    for (const branch of await git.listBranches({ ...at(from) }))
      theirs.set(branch, await git.resolveRef({ ...at(from), ref: `refs/heads/${branch}` }));
    for (const branch of await git.listBranches({ ...at(dir), remote }))
      if (branch !== 'HEAD' && !theirs.has(branch))
        await git.deleteRef({ ...at(dir), ref: `refs/remotes/${remote}/${branch}` });
    for (const [branch, oid] of theirs)
      await git.writeRef({ ...at(dir), ref: `refs/remotes/${remote}/${branch}`, value: oid, force: true });
  };
  /* `clone --no-checkout -- <folder> <into>` of a folder of this browser */
  const cloneFolder = async (from: string, into: string): Promise<void> => {
    if (!(await isRepository(from))) return refuse(`fatal: repository '${from}' does not exist`);
    await git.init({ fs, dir: into, defaultBranch: (await git.currentBranch({ ...at(from) })) ?? 'main' });
    await git.addRemote({ fs, dir: into, remote: 'origin', url: from });
    await fetchFolder(into, from, 'origin');
    const branch = await git.currentBranch({ ...at(from) });
    if (branch) {
      const oid = await git.resolveRef({ fs, dir: into, ref: `refs/remotes/origin/${branch}` });
      await git.writeRef({ fs, dir: into, ref: `refs/heads/${branch}`, value: oid, force: true });
      await git.setConfig({ fs, dir: into, path: `branch.${branch}.remote`, value: 'origin' });
      await git.setConfig({ fs, dir: into, path: `branch.${branch}.merge`, value: `refs/heads/${branch}` });
    }
  };
  /* `worktree add <into> <commit>`: a folder with the commit's files, whose .git names a folder of the repository's that
     holds its own HEAD and index and reaches the repository's objects through a link, as isomorphic-git reads it */
  const addWorktree = async (dir: string, into: string, rev: string): Promise<void> => {
    const oid = await commitNamed(dir, rev);
    const name = into.slice(into.lastIndexOf('/') + 1);
    const own = `${dir}/.git/worktrees/${name}`;
    if (!fs.promises.symlink) return refuse(NOT_HERE, 1);
    await fs.promises.mkdir(own, { recursive: true });
    await fs.promises.symlink(`${dir}/.git/objects`, `${own}/objects`);
    await fs.promises.writeFile(`${own}/HEAD`, oid + '\n');
    await fs.promises.writeFile(`${own}/commondir`, '../..\n');
    await fs.promises.writeFile(`${own}/gitdir`, `${into}/.git\n`);
    const shallow = (await fs.promises.readFile(`${dir}/.git/shallow`, 'utf8').catch(() => '')) as string;
    if (shallow) await fs.promises.writeFile(`${own}/shallow`, shallow);
    await fs.promises.mkdir(into, { recursive: true });
    await fs.promises.writeFile(`${into}/.git`, `gitdir: ${own}\n`);
    await git.checkout({ fs, dir: into, gitdir: own, ref: oid, force: true, cache });
  };

  return {
    remoteAdd: async (dir, [name, to]) => {
      if (await examplesClone(dir)) return refuse(NOT_HERE, 1);
      showcaseAddress(String(to));
      const remote = String(name);
      if (await hasRemote(dir, remote)) return refuse(`error: remote ${remote} already exists.`, 3);
      await git.addRemote({ ...at(dir), remote, url: String(to) });
    },
    /* the remote's section, its branches and the branches that follow one of them, under the other name */
    remoteRename: async (dir, [from, to]) => {
      if (await examplesClone(dir)) return refuse(NOT_HERE, 1);
      const [a, b] = [String(from), String(to)];
      if (!(await hasRemote(dir, a))) return refuse(`error: No such remote: '${a}'`, 2);
      if (a !== b && (await hasRemote(dir, b))) return refuse(`error: remote ${b} already exists.`, 3);
      if (a === b) return;
      const config = (key: string) => git.getConfigAll({ ...at(dir), path: `remote.${a}.${key}` });
      const [urls, pushes, fetches] = await Promise.all([config('url'), config('pushurl'), config('fetch')]);
      const moved = (value: unknown): string => String(value).split(`refs/remotes/${a}/`).join(`refs/remotes/${b}/`);
      for (const [key, values] of [
        ['url', urls],
        ['pushurl', pushes],
        ['fetch', fetches.map(moved)],
      ] as const)
        for (const value of values)
          await git.setConfig({ ...at(dir), path: `remote.${b}.${key}`, value: String(value), append: true });
      await git.deleteRemote({ ...at(dir), remote: a });
      for (const ref of await git.listBranches({ ...at(dir), remote: a })) {
        /* a symbolic one, as HEAD of a remote, says "ref: " and the ref it stands for */
        const value = (await git.resolveRef({ ...at(dir), ref: `refs/remotes/${a}/${ref}`, depth: 1 })).replace(
          /^ref: /,
          '',
        );
        await git.writeRef({
          ...at(dir),
          ref: `refs/remotes/${b}/${ref}`,
          value: moved(value),
          symbolic: !/^[0-9a-f]{40}$/.test(value),
          force: true,
        });
        await git.deleteRef({ ...at(dir), ref: `refs/remotes/${a}/${ref}` });
      }
      for (const branch of await git.listBranches({ ...at(dir) }))
        if ((await git.getConfig({ ...at(dir), path: `branch.${branch}.remote` })) === a)
          await git.setConfig({ ...at(dir), path: `branch.${branch}.remote`, value: b });
    },
    remoteSetUrl: async (dir, [name, to]) => {
      if (await examplesClone(dir)) return refuse(NOT_HERE, 1);
      showcaseAddress(String(to));
      const remote = String(name);
      if (!(await hasRemote(dir, remote))) return refuse(`error: No such remote '${remote}'`, 2);
      await git.setConfig({ ...at(dir), path: `remote.${remote}.url`, value: String(to) });
    },
    /* the remote, its branches, and what the branches that followed one of them said of it */
    remoteRemove: async (dir, [name]) => {
      if (await examplesClone(dir)) return refuse(NOT_HERE, 1);
      const remote = String(name);
      if (!(await hasRemote(dir, remote))) return refuse(`error: No such remote: '${remote}'`, 2);
      for (const branch of await git.listBranches({ ...at(dir) }))
        if ((await git.getConfig({ ...at(dir), path: `branch.${branch}.remote` })) === remote)
          for (const key of ['remote', 'merge'])
            await git.setConfig({ ...at(dir), path: `branch.${branch}.${key}`, value: undefined });
      for (const ref of await git.listBranches({ ...at(dir), remote }))
        await git.deleteRef({ ...at(dir), ref: `refs/remotes/${remote}/${ref}` });
      await git.deleteRemote({ ...at(dir), remote });
    },
    fetch: async (dir, [from]) => {
      /* with no remote, git fetches nothing and says nothing */
      if (!from && !(await git.listRemotes({ ...at(dir) })).length) return;
      const remote = String(from || 'origin');
      const url = await git.getConfig({ ...at(dir), path: `remote.${remote}.url` });
      if (typeof url === 'string' && url.startsWith('/')) {
        if (!(await isRepository(url))) return refuse(`fatal: '${url}' does not appear to be a git repository`);
        await fetchFolder(dir, url, remote);
        return;
      }
      if (url !== settings.address || !settings.http || !settings.through) return refuse(NOT_HERE, 1);
      const shallow = (await shallowOf(dir)).size > 0;
      await git.fetch({
        ...at(dir),
        http: settings.http,
        url: settings.through,
        remote,
        prune: true,
        tags: false,
        singleBranch: false,
        ...(shallow ? { depth: 1 } : {}),
        headers: settings.headers,
      });
    },
    push: async (dir, [to, branch, as, force]) =>
      pushOwn(dir, String(to), String(branch), String(as), Boolean(force), false),
    pushNew: async (dir, [to, branch]) => pushOwn(dir, String(to), String(branch), String(branch), false, true),
    /* a repository of its own in the folder, as a project the New Project wizard made is (spec 105, T029) */
    init: async (dir, [branch]) => {
      await git.init({ fs, dir, defaultBranch: String(branch) });
    },
    clone: async (dir, [from, into, ref]) => {
      if (from !== settings.address || !settings.http || !settings.through) return refuse(NOT_HERE, 1);
      await git.clone({
        fs,
        dir: String(into),
        http: settings.http,
        url: settings.through,
        ...(ref ? { ref: String(ref) } : {}),
        singleBranch: true,
        depth: 1,
        headers: settings.headers,
      });
      await git.setConfig({ fs, dir: String(into), path: 'remote.origin.url', value: settings.address });
      void dir;
    },
    cloneBare: async (_dir, [from, into]) =>
      String(from).startsWith('/') ? cloneFolder(String(from), String(into)) : refuse(NOT_HERE, 1),
    worktree: async (dir, [into, rev]) => addWorktree(dir, String(into), String(rev)),
  };
}
