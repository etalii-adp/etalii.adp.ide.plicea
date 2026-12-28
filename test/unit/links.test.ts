/* Following a link (FR-026, FR-039, FR-047; research R12): the project's own repository as it is checked out, with
   nothing cloned; a branch or a tag of it, or of another repository, from a clone in the data folder with one work
   tree for each; and a link that cannot be followed, or that leads back to its own project, refused in words. */
// tag: real git
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdir, readFile, stat, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { gitStarts } from '../../src/core/git/program/run';
import { Links } from '../../src/core/service/workspace/files/links/links-class';
import { NotFollowed, type Followed, type Place } from '../../src/core/service/workspace/files/links';
import { commit, gitIn, tempFolder, write } from './on-disk';
import { leading } from '../../src/core/platform/present';

const WIDGET = 'id: widg0000\nname: "Widget"\nkind: adp/structure-group@0.0.1\n';
const FILES: Record<string, string> = {
  'project/.adp': 'id: root0000\nname: "Shop"\nkind: adp/structure-solution@0.0.1\n',
  'project/sub/.adp': 'id: sub00000\nname: "Sub"\nkind: adp/structure-group@0.0.1\n',
  'parts/widget/.adp': WIDGET,
  'parts/widget/notes.md': '# As committed\n',
  'parts/gadget/.adp': 'id: gadg0000\nname: "Gadget"\nkind: adp/structure-group@0.0.1\n',
};

/* a repository with a project and two parts beside it, and the folder the program keeps its clones in */
async function made() {
  const home = await tempFolder('links');
  const repository = join(home, 'clone');
  await write(repository, FILES);
  const git = commit(repository);
  const data = join(home, 'data', 'links');
  let now = 1_000_000;
  const links = new Links(data, () => now);
  const project: Place = { repository, commit: '', root: 'project', tree: repository };
  const head = (...at: string[]): string => git('rev-parse', at[0] ?? 'HEAD').trim();
  return {
    home,
    repository,
    git,
    data,
    links,
    project,
    head,
    later: (ms: number) => {
      now += ms;
    },
  };
}
const there = (path: string): Promise<boolean> =>
  stat(path).then(
    () => true,
    () => false,
  );
/* why a link is not followed */
const why = async (run: Promise<unknown>): Promise<string> => {
  try {
    await run;
  } catch (error) {
    if (error instanceof NotFollowed) {
      return error.message;
    }
    throw error;
  }
  throw new Error('It was followed.');
};
const trees = (folder: string): string[] =>
  execFileSync('git', ['worktree', 'list', '--porcelain'], { cwd: folder, encoding: 'utf8' })
    .split('\n')
    .filter(line => line.startsWith('worktree '));
const read = (followed: Followed, file: string): Promise<string> => readFile(join(followed.folder, file), 'utf8');

test('a link into the own repository with no branch is read as it is checked out, and nothing is cloned', async () => {
  const { repository, git, data, links, project } = await made();
  git('branch', 'features/next');
  git('tag', 'v1');
  await writeFile(join(repository, 'parts', 'widget', 'notes.md'), '# As it is now\n');
  const followed = await links.follow({ repository: '.', root: 'parts/widget' }, [project]);
  assert.deepEqual(
    [followed.folder, followed.tree, followed.repository, followed.commit, followed.root, followed.ref],
    [join(repository, 'parts', 'widget'), repository, repository, '', 'parts/widget', ''],
  );
  /* the file as it is in the folder, with what nobody committed yet */
  assert.equal(await read(followed, 'notes.md'), '# As it is now\n');
  /* what a link into this repository can follow: its branches, then its tags */
  assert.deepEqual(followed.refs, ['features/next', 'main', 'v1']);
  assert.equal(await there(data), false, 'Something was written in the data folder for a folder that is checked out.');
});

test('a branch or a tag of the own repository is read from a clone in the data folder, a work tree for each', async () => {
  const { repository, git, data, links, project, head } = await made();
  git('tag', 'v1');
  const first = head();
  await writeFile(join(repository, 'parts', 'widget', 'notes.md'), '# Committed later\n');
  git('commit', '--quiet', '-am', 'Later');
  await writeFile(join(repository, 'parts', 'widget', 'notes.md'), '# Not committed\n');
  const before = git('status', '--porcelain');

  const onMain = await links.follow({ repository: '.', ref: 'main', root: 'parts/widget' }, [project]);
  assert.ok(onMain.folder.startsWith(data), `${onMain.folder} is not in the data folder.`);
  assert.deepEqual(
    [onMain.commit, onMain.ref, onMain.root, onMain.repository],
    [head(), 'main', 'parts/widget', repository],
  );
  /* the branch as it was committed, not the folder as it is */
  assert.equal(await read(onMain, 'notes.md'), '# Committed later\n');
  assert.deepEqual(onMain.refs, ['main', 'v1']);

  /* another link at the same branch reads the same work tree, and a tag has one of its own */
  const again = await links.follow({ repository: '.', ref: 'main', root: 'parts/gadget' }, [project]);
  const tagged = await links.follow({ repository: '.', ref: 'v1', root: 'parts/widget' }, [project]);
  assert.equal(again.tree, onMain.tree);
  assert.notEqual(tagged.tree, onMain.tree);
  assert.equal(tagged.commit, first);
  assert.equal(await read(tagged, 'notes.md'), '# As committed\n');
  const [kept] = leading(await readdir(data), 1);
  assert.deepEqual(await readdir(data), [kept], 'There is more than one clone of one repository.');
  assert.deepEqual((await readdir(join(data, kept))).sort(), ['repository', 'trees']);
  assert.deepEqual((await readdir(join(data, kept, 'trees'))).sort(), ['main', 'v1']);
  assert.equal(trees(join(data, kept, 'repository')).length, 3);

  /* nothing of it is in the project's own repository: no work tree, no branch, no change */
  assert.equal(trees(repository).length, 1);
  assert.equal(git('status', '--porcelain'), before);
  assert.equal(git('branch', '--format=%(refname:short)').trim(), 'main');

  /* a branch with / in its name */
  git('branch', 'features/next');
  const next = await links.follow({ repository: '.', ref: 'features/next', root: 'parts/widget' }, [project]);
  assert.equal(next.commit, head());
  assert.deepEqual((await readdir(join(data, kept, 'trees'))).sort(), ['features%2Fnext', 'main', 'v1']);
});

test('links that read one clone ask git for its branches and tags once, and again once they changed', async () => {
  const { git, links, project, head } = await made();
  git('tag', 'v1');
  const first = await links.follow({ repository: '.', ref: 'main', root: 'parts/widget' }, [project]);
  const asked = gitStarts().refs ?? 0;
  const second = await links.follow({ repository: '.', ref: 'main', root: 'parts/gadget' }, [project]);
  const tagged = await links.follow({ repository: '.', ref: 'v1', root: 'parts/widget' }, [project]);
  assert.equal((gitStarts().refs ?? 0) - asked, 0, 'git was asked again for what it had said of the same clone.');
  assert.deepEqual([second.refs, second.heads], [first.refs, first.heads]);
  assert.equal(tagged.tag, true);

  /* a branch that was made since is found, and so is where a branch stands now */
  git('branch', 'features/next');
  const next = await links.follow({ repository: '.', ref: 'features/next', root: 'parts/widget' }, [project]);
  assert.deepEqual(next.refs, ['features/next', 'main', 'v1']);
  git('commit', '--quiet', '--allow-empty', '-m', 'Later');
  const updated = await links.follow({ repository: '.', ref: 'main', root: 'parts/widget' }, [project], true);
  assert.equal(updated.commit, head());
});

test('a work tree stays at its commit until the link is updated, for another repository as for the own one', async () => {
  const { home, repository, git, data, links, project, head } = await made();
  /* another repository, by an address: a folder of this computer that is a bare repository */
  const address = join(home, 'other.git');
  execFileSync('git', ['clone', '--quiet', '--bare', repository, address]);
  const theirs = join(home, 'theirs');
  execFileSync('git', ['clone', '--quiet', address, theirs]);
  const other = gitIn(theirs);

  const followed = await links.follow({ repository: address, ref: 'main', root: 'parts/widget' }, [project]);
  assert.deepEqual([followed.repository, followed.commit, followed.before], [address, head(), '']);
  assert.ok(followed.folder.startsWith(data));
  assert.equal((await readdir(data)).length, 1);

  await writeFile(join(theirs, 'parts', 'widget', 'notes.md'), '# Theirs, later\n');
  other('commit', '--quiet', '-am', 'Theirs');
  other('push', '--quiet', 'origin', 'main');
  const pushed = other('rev-parse', 'HEAD').trim();
  /* followed again it is where it was */
  const still = await links.follow({ repository: address, ref: 'main', root: 'parts/widget' }, [project]);
  assert.deepEqual([still.commit, await read(still, 'notes.md')], [head(), '# As committed\n']);
  /* updated, it is where the branch is now, and says where it was */
  const updated = await links.follow({ repository: address, ref: 'main', root: 'parts/widget' }, [project], true);
  assert.deepEqual(
    [updated.commit, updated.before, await read(updated, 'notes.md')],
    [pushed, head(), '# Theirs, later\n'],
  );
  assert.equal(updated.tree, followed.tree);

  /* the own repository the same: a commit made in it shows under the link once the link is updated */
  const own = await links.follow({ repository: '.', ref: 'main', root: 'parts/widget' }, [project]);
  await writeFile(join(repository, 'parts', 'widget', 'notes.md'), '# Ours, later\n');
  git('commit', '--quiet', '-am', 'Ours');
  assert.equal(
    (await links.follow({ repository: '.', ref: 'main', root: 'parts/widget' }, [project])).commit,
    own.commit,
  );
  const ours = await links.follow({ repository: '.', ref: 'main', root: 'parts/widget' }, [project], true);
  assert.deepEqual([ours.commit, ours.before, await read(ours, 'notes.md')], [head(), own.commit, '# Ours, later\n']);
  /* a branch that was made after the clone was is found without an update */
  git('branch', 'made-later');
  assert.equal(
    (await links.follow({ repository: '.', ref: 'made-later', root: 'parts/gadget' }, [project])).commit,
    head(),
  );
});

test('a link that cannot be followed says why', async () => {
  const { home, repository, links, project, later } = await made();
  const follow = (link: { repository: string; ref?: string; root?: string }, through: Place[] = [project]) =>
    why(links.follow(link, through));

  assert.equal(
    await follow({ repository: '.', root: 'parts/nowhere' }),
    'This repository has no folder parts/nowhere.',
  );
  assert.equal(
    await follow({ repository: '.', root: 'parts/widget/notes.md' }),
    'This repository has no folder parts/widget/notes.md.',
  );
  assert.equal(
    await follow({ repository: '.', ref: 'main', root: 'parts/nowhere' }),
    'This repository at main has no folder parts/nowhere.',
  );
  assert.equal(
    await follow({ repository: '.', ref: 'nothing', root: 'parts/widget' }),
    'This repository has no branch or tag called nothing.',
  );
  /* the remote was asked for it a moment ago: a link that is read again does not ask it again */
  const fetched = gitStarts().fetch ?? 0;
  assert.equal(
    await follow({ repository: '.', ref: 'nothing', root: 'parts/widget' }),
    'This repository has no branch or tag called nothing.',
  );
  assert.equal((gitStarts().fetch ?? 0) - fetched, 0);
  /* a root is a folder of the repository, as it is written */
  for (const root of [
    '../clone/parts/widget',
    '/etc',
    'parts//widget',
    'parts\\widget',
    'C:/parts',
    '.git/hooks',
    'parts/./widget',
  ]) {
    assert.match(await follow({ repository: '.', root }), /is not a folder of a repository/, root);
  }
  /* a ref is a name, and never an option of git */
  assert.match(
    await follow({ repository: '.', ref: '--upload-pack=x', root: 'parts/widget' }),
    /no branch or tag|not a name/,
  );
  /* another repository needs a branch or a tag */
  assert.equal(
    await follow({ repository: join(home, 'elsewhere.git') }),
    'It names a repository and no branch or tag of it.',
  );
  /* a folder written from where somebody stands is no address: it would be read from the data folder */
  assert.equal(
    await follow({ repository: 'clone', ref: 'main', root: 'parts/widget' }),
    '"clone" is not the address of a repository: it is written as git clones it in a terminal, as ../name for a repository beside this one, or as "." for the repository the link is in.',
  );
  /* an address git does not take, and one with a password in it, which is said without it */
  assert.match(await follow({ repository: 'ext::sh -c id', ref: 'main' }), /not an address/);
  const secret = await follow({ repository: 'https://someone:a-token@example.test/x.git', ref: 'main' });
  assert.match(secret, /password or a token/);
  assert.doesNotMatch(secret, /a-token/);

  /* a repository that is not there cannot be cloned; it is not tried again at once, and is once a while has passed */
  const address = join(home, 'elsewhere.git');
  const first = await follow({ repository: address, ref: 'main' });
  assert.ok(first.startsWith(`${address} cannot be cloned. `), first);
  execFileSync('git', ['clone', '--quiet', '--bare', repository, address]);
  assert.equal(await follow({ repository: address, ref: 'main', root: 'parts/nowhere' }), first);
  later(30_001);
  assert.equal(
    await follow({ repository: address, ref: 'main', root: 'parts/nowhere' }),
    `${address} at main has no folder parts/nowhere.`,
  );

  /* a folder that leads out of its repository through a link in the file system */
  await symlink(home, join(repository, 'parts', 'out'));
  assert.equal(
    await follow({ repository: '.', root: 'parts/out' }),
    'parts/out leads out of its repository through a link in the file system.',
  );
});

test('a link that leads back to its own project is refused, and one to another commit of it is not', async () => {
  const { repository, git, links, project, head } = await made();
  const follow = (link: { repository: string; ref?: string; root?: string }, through: Place[] = [project]) =>
    why(links.follow(link, through));
  /* the project's own folder, a folder that holds it, and a folder in it */
  assert.equal(
    await follow({ repository: '.', root: 'project' }),
    "It leads back to its own project: project holds the project's folder.",
  );
  assert.equal(
    await follow({ repository: '.' }),
    "It leads back to its own project: the root of the repository holds the project's folder.",
  );
  assert.equal(
    await follow({ repository: '.', root: 'project/sub' }),
    "It leads back to its own project: project/sub is in the project's folder.",
  );
  /* at the branch that is checked out it is the same commit; a folder beside the project is none of this */
  assert.match(await follow({ repository: '.', ref: 'main', root: 'project' }), /^It leads back to its own project/);
  assert.equal(
    (await links.follow({ repository: '.', ref: 'main', root: 'parts/widget' }, [project])).root,
    'parts/widget',
  );
  /* the project as it was at a tag is another commit, and is read */
  git('tag', 'v1');
  await writeFile(join(repository, 'project', 'later.md'), '# Later\n');
  git('add', '.');
  git('commit', '--quiet', '-m', 'Later');
  const earlier = await links.follow({ repository: '.', ref: 'v1', root: 'project' }, [project]);
  assert.equal(earlier.commit, head('v1'));
  assert.notEqual(earlier.commit, head());
  /* read through that link, the same folder at the same tag leads back to the link, whichever way it is named */
  for (const link of [
    { repository: '.', root: 'project' },
    { repository: '.', ref: 'v1', root: 'project/sub' },
    { repository, ref: 'v1' },
  ]) {
    assert.match(await follow(link, [project, earlier]), /^It leads back to a link it is read through/);
  }
  /* and a part beside it is read from the same work tree, with nothing cloned for it */
  const beside = await links.follow({ repository: '.', root: 'parts/widget' }, [project, earlier]);
  assert.deepEqual([beside.tree, beside.commit, beside.ref], [earlier.tree, earlier.commit, '']);
  assert.equal(await read(beside, 'notes.md'), '# As committed\n');
  /* a link is read through eight others at most */
  const deep = [project, ...Array.from({ length: 8 }, () => beside)];
  assert.equal(await follow({ repository: '.', root: 'parts/gadget' }, deep), 'It is read through more than 8 links.');
});
