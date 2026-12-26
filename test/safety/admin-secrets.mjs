/* Looks for what authenticates in everything the administration portal answers and in everything git would carry of
   the data folder (spec 101, FR-034, FR-035, FR-045, SC-003): node test/safety/admin-secrets.mjs. A token is planted in
   the address of a remote, a credential helper and a header in a repository's configuration, and a user gets a known
   password. The administrator then opens every user, workspace and repository, asks for every size and commits. After
   that every byte the program sent over the administrator's connection, and every file git names in the data folder,
   is read for each of them and for what accounts.yaml and sessions.yaml hold. Every secret is made for this run. */
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ADMIN, ADMIN_STORAGE, connection, gitIn, newPassword, startProgram } from '../e2e/program.mjs';

const found = [];
const program = await startProgram();
const adminPort = { port: Number(new URL(program.admin).port) };
const secret = name => `${name}-${randomBytes(9).toString('base64url')}`;
const planted = {
  'the token in the address of a remote': secret('tok'),
  'the user name in the address of a remote': secret('usr'),
  'the header of the configuration': secret('hdr'),
  'the credential helper of the configuration': secret('helper'),
  'the password of a user': newPassword(),
};
const dana = { name: 'Dana Lee', email: 'dana@example.test' };
const root = join(program.data, 'data');
const carried = [];
const read = { users: 0, repositories: 0, sizes: 0, refused: 0 };

try {
  /* the administrator signs in, and what its window is sent from then on is kept */
  const before = await connection(adminPort, '', undefined, ADMIN_STORAGE);
  const signed = await before.wire.call(before.Identity.method.signIn, {
    email: ADMIN.name,
    password: ADMIN.password,
    keep: true,
  });
  before.wire.close();
  const { wire, Admin, Projects, Solution, Content, Git, Refused } = await connection(
    adminPort,
    signed.session,
    undefined,
    ADMIN_STORAGE,
    carried,
  );
  const { userId } = await wire.call(Admin.method.addUser, { ...dana, password: planted['the password of a user'] });

  /* the user signs in, keeps the sign-in, and makes a project: a repository in its first workspace */
  const user = await connection(program);
  const session = (
    await user.wire.call(user.Identity.method.signIn, {
      email: dana.email,
      password: planted['the password of a user'],
      keep: true,
    })
  ).session;
  user.wire.close();
  planted['the sign-in of a user'] = session;
  const mine = await connection(program, session);
  const made = await mine.wire.call(mine.Projects.method.create, {
    name: 'Web Shop',
    sizeId: 'web',
    optionIds: ['csharp'],
    recipeIds: ['docs'],
  });
  mine.wire.close();
  const clone = made.project.repository;
  const git = gitIn(clone);
  git(
    'remote',
    'add',
    'origin',
    `https://${planted['the user name in the address of a remote']}:${planted['the token in the address of a remote']}@example.test/shop.git`,
  );
  git('config', 'http.extraheader', `Authorization: Bearer ${planted['the header of the configuration']}`);
  git('config', 'credential.helper', `store --file=${planted['the credential helper of the configuration']}`);
  git('add', '-A');
  git('commit', '-m', 'The shop');

  /* the administrator opens everything there is */
  const projectId = (await wire.call(Projects.method.read, {})).projects[0].id;
  await wire.call(Projects.method.open, { projectId });
  /* the data folder was open when the user made its project: the program sees the new file a moment later */
  const items = new Map();
  for (let tries = 0; tries < 100; tries++) {
    const solution = await wire.call(Solution.method.read, { projectId });
    const all = await wire.call(Solution.method.find, { projectId });
    for (const item of solution.items) {
      items.set(item.id, item);
    }
    for (const level of all.levels) {
      for (const item of level.items) {
        items.set(item.id, item);
      }
    }
    if ([...items.values()].some(item => item.kind === 'admin-repository')) {
      break;
    }
    await new Promise(done => setTimeout(done, 100));
  }
  const refused = async call => {
    try {
      await call;
      return false;
    } catch (error) {
      if (!(error instanceof Refused)) {
        throw error;
      }
      read.refused++;
      return true;
    }
  };
  for (const item of items.values()) {
    await refused(wire.call(Solution.method.expand, { projectId, itemId: item.id }));
    await refused(wire.call(Content.method.read, { projectId, itemId: item.id }));
    await refused(wire.call(Content.method.readFile, { projectId, ownerId: item.id, path: '.adp' }));
    /* what is in the clone is asked for, by every name that could reach it, and has to be refused */
    for (const path of ['web-shop/.git/config', 'web-shop/.adp', '../default/web-shop/.git/config']) {
      if (!(await refused(wire.call(Content.method.readFile, { projectId, ownerId: item.id, path })))) {
        found.push(`${item.name} answered the file ${path} of a user's repository.`);
      }
    }
    if (item.kind === 'admin-user') {
      read.users++;
    }
    if (item.kind === 'admin-repository') {
      read.repositories++;
      const details = await wire.call(Admin.method.readRepository, { repositoryId: item.id });
      if (details.remotes[0]?.fetch !== 'https://example.test/shop.git') {
        found.push(`The address of the remote is shown as ${details.remotes[0]?.fetch}.`);
      }
    }
    if (item.kind === 'admin-repository' || item.kind === 'admin-workspace') {
      await wire.call(Admin.method.calculateSize, { id: item.id });
      read.sizes++;
    }
  }
  await wire.call(Admin.method.readUsers, {});
  for (let tries = 0; tries < 200; tries++) {
    const sizes = (await wire.call(Admin.method.readSizes, {})).sizes;
    if (sizes.length === read.sizes && sizes.every(size => size.at)) {
      break;
    }
    await new Promise(done => setTimeout(done, 50));
  }
  await wire.call(Git.method.read, { projectId });
  /* another name, committed through the portal; and everything else that git would take, committed by hand */
  await wire.call(Admin.method.setAccount, { userId, name: 'Dana Li' });
  const userItem = [...items.values()].find(item => item.kind === 'admin-user');
  await wire.call(Git.method.commit, {
    projectId,
    message: 'Dana has another name',
    files: [{ itemId: userItem.id, path: '.adp' }],
  });
  await wire.call(Git.method.read, { projectId });
  wire.close();
  execFileSync('git', ['add', '-A'], { cwd: root });
  execFileSync('git', ['-c', 'user.name=A test', '-c', 'user.email=test@example.test', 'commit', '-m', 'All'], {
    cwd: root,
  });
} catch (error) {
  found.push('The administrator could not do what the search is made after: ' + (error.stack ?? error.message));
}
await program.stop();

/* what the accounts and the sign-ins of both portals hold */
const held = {};
for (const [what, file] of [
  ['the accounts', join(program.data, 'accounts.yaml')],
  ['the sign-ins', join(program.data, 'sessions.yaml')],
  ["the administrator's accounts", join(program.data, 'admin', 'accounts.yaml')],
  ["the administrator's sign-ins", join(program.data, 'admin', 'sessions.yaml')],
]) {
  const text = await readFile(file, 'utf8').catch(() => '');
  const values = [...text.matchAll(/\b(?:hash|salt): ([0-9a-f]{32,})\b/g)].map(match => match[1]);
  if (!values.length) {
    found.push(`${file} holds nothing that was made of a password or a sign-in: the wrong folder?`);
  }
  values.forEach((value, at) => (held[`${what} (${at + 1})`] = value));
}
const secrets = { ...planted, ...held, "the administrator's password": ADMIN.password };
const forms = text => [text, encodeURIComponent(text), Buffer.from(text).toString('base64')];
const search = (bytes, where) => {
  const text = bytes.toString('latin1');
  for (const [what, value] of Object.entries(secrets)) {
    if (forms(value).some(form => text.includes(form))) {
      found.push(`${where} holds ${what}.`);
    }
  }
};

const sent = Buffer.concat(carried);
search(sent, "What the administrator's connection carried");
/* the search read what it should: the connection carried the user, the address as it is shown, and a size */
for (const [what, text] of [
  ['the email of the user', dana.email],
  ['the address of the remote as it is shown', 'https://example.test/shop.git'],
  ['the repository', 'web-shop'],
]) {
  if (!sent.toString('latin1').includes(text)) {
    found.push(`The connection did not carry ${what}: the search read too little.`);
  }
}
if (!read.users || !read.repositories || read.sizes < 2) {
  found.push(`Too little was opened: ${JSON.stringify(read)}.`);
}

const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
for (const file of tracked) {
  search(await readFile(join(root, file)), `${file} of the data folder, which git tracks,`);
}
if (!tracked.includes('users/dana-lee/.adp')) {
  found.push('The file of the user is not among what git tracks.');
}
if (tracked.some(file => file.startsWith('users/dana-lee/default/web-shop/'))) {
  found.push("Git tracks files of a user's repository in the data folder.");
}
/* and every commit of the data folder, as git would push it */
search(
  execFileSync('git', ['log', '-p', '--all'], { cwd: root, maxBuffer: 64 * 1024 * 1024 }),
  'The history of the data folder',
);

for (const line of found) {
  console.log('FAIL  ' + line);
}
console.log(
  found.length
    ? `\n${found.length} findings.`
    : `Nothing that authenticates in ${sent.length} bytes the administrator's connection carried, ${tracked.length} files git tracks in the data folder, or its history (${Object.keys(secrets).length} secrets sought).`,
);
process.exit(found.length ? 1 : 0);
