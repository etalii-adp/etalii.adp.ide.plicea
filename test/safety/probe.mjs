/* The probe: what somebody who is not a page of the program tries on it, and that each try is refused (FR-046, SC-010):
   node test/safety/probe.mjs. Its first part: the program is reached only from its own pages on the computer itself.
   A page of another site, a name that was pointed at this computer, and another computer each get nothing. Its second
   part: git is asked what the program's table has and nothing else, whatever a page sends (FR-036, FR-048, FR-057;
   research R13). A file outside the project, a path or a ref made to read as an option, and an action the table does
   not have are each refused, and git in a terminal finds nothing done. Its third part: the files (FR-047, FR-048). A
   file outside the project is neither read nor written, by a path that climbs, a whole path, or a link in the file
   system that leads out; a link of the project names no address that runs a command and no folder outside its
   repository, whether a page asks for it or a file of the repository says it; and opening and browsing a repository
   runs nothing the repository names. */
import '../git-settings.mjs';
import { build } from 'esbuild';
import { existsSync } from 'node:fs';
import { chmod, mkdir, readFile, symlink, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { connect } from 'node:net';
import { networkInterfaces } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { WebSocket } from 'ws';
import { connection, makeClone, newPassword, startProgram } from '../e2e/program.mjs';

const program = await startProgram();
const { port } = program;
const own = `127.0.0.1:${port}`;
let failed = 0;
let ran = 0;
async function probe(name, run) {
  ran++;
  try {
    await run();
    console.log(`ok    ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL  ${name}\n      ${String(e.message).split('\n').slice(0, 6).join('\n      ')}`);
  }
}
const equal = (actual, expected, what) => {
  if (actual !== expected) {
    throw new Error(`${what}: ${actual} where ${expected} was expected`);
  }
};

/* a request for a page, with the Host it names; what comes back */
const get = (path, host, method = 'GET') =>
  new Promise((done, failed) => {
    const asked = request({ host: '127.0.0.1', port, path, method, headers: { Host: host }, agent: false }, answer => {
      let body = '';
      answer.setEncoding('utf8').on('data', chunk => (body += chunk));
      answer.on('end', () => {
        done({ status: answer.statusCode, headers: answer.headers, body });
      });
    });
    asked.on('error', failed);
    asked.end();
  });
/* a request as its bytes, for what a client of HTTP would not send; the first line of what comes back */
const raw = text =>
  new Promise((done, failed) => {
    const socket = connect(port, '127.0.0.1', () => socket.write(text));
    let answer = '';
    socket.setEncoding('utf8').on('data', chunk => (answer += chunk));
    socket.on('close', () => {
      done(answer.split('\r\n')[0]);
    });
    socket.on('error', failed);
    setTimeout(() => socket.destroy(), 3000).unref();
  });
/* a WebSocket as it is asked for; 'open', or the status it was refused with */
const socket = (path, headers) =>
  new Promise(done => {
    const { Origin: origin, ...rest } = headers;
    const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`, { origin, headers: rest });
    ws.on('open', () => {
      ws.terminate();
      done('open');
    });
    ws.on('unexpected-response', (_request, answer) => {
      answer.resume();
      done(answer.statusCode);
    });
    ws.on('error', error => {
      done('error: ' + error.message);
    });
  });
/* whether anything answers on an address of this computer at the program's port */
const answers = address =>
  new Promise(done => {
    const tried = connect({ host: address, port, timeout: 1500 });
    tried.on('connect', () => {
      tried.destroy();
      done(true);
    });
    tried.on('timeout', () => {
      tried.destroy();
      done(false);
    });
    tried.on('error', () => {
      done(false);
    });
  });

await probe('a page is given to a request that names the program itself, and no other site may frame it', async () => {
  for (const host of [own, `localhost:${port}`]) {
    const page = await get('/', host);
    equal(page.status, 200, `GET / for ${host}`);
    equal(page.headers['x-frame-options'], 'DENY', 'X-Frame-Options');
    const policy = (page.headers['content-security-policy'] ?? '').split('; ');
    for (const rule of ["script-src 'self' 'wasm-unsafe-eval'", "object-src 'none'", "frame-ancestors 'none'"]) {
      if (!policy.includes(rule)) {
        throw new Error(`The Content-Security-Policy has no ${rule}: ${policy.join('; ')}`);
      }
    }
    equal(page.headers['cache-control'], 'no-store', 'Cache-Control');
    if (!page.body.includes('<html')) {
      throw new Error('What came back is not a page.');
    }
  }
});

await probe('a request with another Host is refused, whatever it asks for', async () => {
  for (const host of [
    'evil.example',
    `evil.example:${port}`,
    `127.0.0.1.evil.example:${port}`,
    `127.0.0.1:${port + 1}`,
    '127.0.0.1',
    `[::1]:${port}`,
    `0.0.0.0:${port}`,
  ]) {
    for (const path of ['/', '/login/', '/storage']) {
      const answer = await get(path, host);
      equal(answer.status, 403, `GET ${path} for ${host}`);
      if (answer.body.includes('<html')) {
        throw new Error(`A page was given to ${host}.`);
      }
    }
  }
  equal(await raw('GET / HTTP/1.0\r\n\r\n'), 'HTTP/1.1 403 Forbidden', 'a request that names no host');
});

await probe('only pages are read: nothing is taken, and nothing outside the pages is given', async () => {
  for (const method of ['POST', 'PUT', 'DELETE', 'PATCH']) {
    equal((await get('/', own, method)).status, 405, `${method} /`);
  }
  for (const path of ['/storage', '/nothing', '/login/nothing.js', '/.adp', '/accounts.yaml']) {
    equal((await get(path, own)).status, 404, `GET ${path}`);
  }
  /* a path that climbs out of the pages, as a client that does not tidy it sends it */
  for (const path of [
    '/../package.json',
    '/../../etc/passwd',
    '/%2e%2e/%2e%2e/etc/passwd',
    '/login/..%2f..%2fpackage.json',
    '/..\\..\\package.json',
    '//etc/passwd',
  ]) {
    equal(
      await raw(`GET ${path} HTTP/1.1\r\nHost: ${own}\r\nConnection: close\r\n\r\n`),
      'HTTP/1.1 404 Not Found',
      path,
    );
  }
});

await probe('a WebSocket is let in from a page of the program, and from nowhere else', async () => {
  equal(await socket('/storage', { Origin: `http://${own}` }), 'open', 'from its own page');
  for (const origin of [
    'https://evil.example',
    `http://evil.example:${port}`,
    `https://${own}`,
    `http://127.0.0.1:${port + 1}`,
    /* another name of the same computer is another origin to a browser */
    `http://localhost:${port}`,
    'null',
    'file://',
    undefined,
  ]) {
    equal(await socket('/storage', { Origin: origin }), 403, `from ${origin ?? 'no origin'}`);
  }
  /* a name that was pointed at this computer: the page and the request agree, and neither is the program's */
  equal(
    await socket('/storage', { Origin: `http://evil.example:${port}`, Host: `evil.example:${port}` }),
    403,
    'from a name pointed at this computer',
  );
  equal(await socket('/', { Origin: `http://${own}` }), 404, 'a WebSocket that is not the storage');
  equal(await socket('/storage/more', { Origin: `http://${own}` }), 404, 'a WebSocket beside the storage');
});

await probe('an address that is not the computer itself does not answer', async () => {
  equal(await answers('127.0.0.1'), true, '127.0.0.1');
  const others = Object.values(networkInterfaces())
    .flat()
    .filter(address => address && !address.internal)
    .map(address => address.address);
  for (const address of [...others, '::1']) {
    equal(await answers(address), false, address);
  }
  console.log(
    others.length
      ? `      tried ${others.join(', ')} and ::1`
      : '      this computer has no address but its own; ::1 was tried',
  );
});

await probe(
  'a connection of a page nobody signed in on is answered who is signed in, and nothing of a project',
  async () => {
    const { wire, Identity, Projects, Refused } = await connection(program);
    try {
      const read = await wire.call(Identity.method.read, {});
      equal(read.signedIn, false, 'signed in');
      const refusal = await wire.call(Projects.method.read, {}).catch(error => error);
      if (!(refusal instanceof Refused)) {
        throw new Error('The list of projects was answered.');
      }
      equal(refusal.code, 'signed-out', 'the refusal');
    } finally {
      wire.close();
    }
  },
);

/* ---- the second part: git ---------------------------------------------------------------------------------------- */

/* a clone with a project in a folder of it, and beside the project a file that is changed and one git does not track */
const clone = await makeClone(program.home, 'probed');
clone.git('config', 'user.name', 'A probe');
clone.git('config', 'user.email', 'probe@example.test');
await writeFile(join(clone.folder, '.adp'), (await readFile(join(clone.folder, '.adp'), 'utf8')) + '# changed\n');
await writeFile(join(clone.folder, 'outside.md'), '# Outside the project\n');
await writeFile(join(clone.inner, 'inside.md'), '# Inside the project\n');
/* what git in a terminal says of the clone: where it is, what is changed, and how it is set up */
const told = async () =>
  [
    clone.git('rev-parse', 'HEAD'),
    clone.git('status', '--porcelain', '--untracked-files=all'),
    clone.git('for-each-ref'),
    await readFile(join(clone.folder, '.git', 'config'), 'utf8'),
  ].join('\n');

await probe(
  'a commit or a rollback of a file outside the project, or of a path made to read as an option, is refused, and so is a clone of what is no address into what is no empty folder',
  async () => {
    const { wire, Identity, Projects, Solution, Git, Refused } = await connection(program);
    try {
      await wire.call(Identity.method.createAccount, {
        name: 'A probe',
        email: 'probe@example.test',
        password: newPassword(),
        startCode: program.startCode,
      });
      const { project } = await wire.call(Projects.method.add, { folder: clone.folder, root: 'examples/charging' });
      const projectId = project.id;
      const { rootId } = await wire.call(Solution.method.read, { projectId });
      const read = await wire.call(Git.method.read, { projectId });
      equal(
        JSON.stringify(read.roots[0].changes.flatMap(group => group.files.map(file => file.path))),
        '["inside.md"]',
        'the changes of the project, which has a changed file and a new one beside it',
      );
      const before = await told();
      const refused = async (what, method, request) => {
        const answer = await wire.call(method, { projectId, ...request }).catch(error => error);
        if (!(answer instanceof Refused)) {
          throw new Error(`${what} was not refused.`);
        }
        equal(await told(), before, `what git says after ${what}`);
      };
      const paths = [
        '../../.adp',
        '../../outside.md',
        '../.adp',
        resolve(clone.folder, 'outside.md'),
        '.git/config',
        '--amend',
        '--all',
        '-a',
        '--pathspec-from-file=/etc/hostname',
        ':(top).adp',
        ':/',
        '.',
        '',
      ];
      for (const path of paths) {
        const files = [{ itemId: rootId, path }];
        await refused(`a commit of "${path}"`, Git.method.commit, { message: 'A probe', files });
        await refused(`a commit of "${path}" beside a file of the project`, Git.method.commit, {
          message: 'A probe',
          files: [{ itemId: rootId, path: 'inside.md' }, ...files],
        });
        await refused(`a rollback of "${path}"`, Git.method.rollback, { files });
      }
      await refused('a commit for an item that is not there', Git.method.commit, {
        message: 'A probe',
        files: [{ itemId: 'nothing', path: 'inside.md' }],
      });
      /* a branch made to read as an option: the branches are not offered yet, and nothing is done with one */
      for (const ref of ['--orphan', '-f', '--detach', 'main --force', '-']) {
        await refused(`a checkout of "${ref}"`, Git.method.checkout, { ref });
      }
      /* a push goes to the remote of the project's own repository and nowhere a page names */
      for (const root of ['--mirror', '--force', '../..', 'origin']) {
        await refused(`a push to "${root}"`, Git.method.push, { root });
      }

      /* a file whose name reads as an option is a file: the commit takes it, and is no other commit for it */
      await writeFile(join(clone.inner, '--amend'), 'A file with the name of an option.\n');
      const head = clone.git('rev-parse', 'HEAD').trim();
      await wire.call(Git.method.commit, {
        projectId,
        message: 'A file with a name',
        files: [{ itemId: rootId, path: '--amend' }],
      });
      equal(clone.git('rev-parse', 'HEAD~1').trim(), head, 'the commit before the new one');
      equal(
        clone.git('show', '--name-status', '--format=%s', 'HEAD').trim(),
        'A file with a name\n\nA\texamples/charging/--amend',
        'the commit of a file whose name reads as an option',
      );
      equal(
        clone.git('status', '--porcelain', '--untracked-files=all'),
        ' M .adp\n?? examples/charging/inside.md\n?? outside.md\n',
        'what is left: the changes beside the project, and the file that was not named',
      );

      /* a clone: an address that runs a command, reads as an option or holds a password, a branch and a root folder
         that read as something else, and a folder that holds something are refused, and nothing is written */
      const into = join(program.home, 'cloned');
      const asIs = await told();
      const clones = [
        { what: 'an address that runs a command', request: { address: 'ext::sh -c touch% written', folder: into } },
        { what: 'an address that is an option', request: { address: '--upload-pack=touch written', folder: into } },
        {
          what: 'an address with a password',
          request: { address: `https://probe:${newPassword()}@127.0.0.1:9/x.git`, folder: into },
        },
        { what: 'a folder further away than beside the repository', request: { repository: '../../probed' } },
        { what: 'a folder beside the repository that climbs on', request: { repository: '../probed/../../probed' } },
        { what: 'the folder above the repository', request: { repository: '../..' } },
        { what: 'a folder in the repository', request: { repository: './beside' } },
        { what: 'a folder beside the repository that is none', request: { repository: '../aside' } },
        {
          what: 'a branch that is an option',
          request: { address: clone.folder, folder: into, ref: '--upload-pack=touch written' },
        },
        { what: 'a root folder above the clone', request: { address: clone.folder, folder: into, root: '../..' } },
        { what: 'a folder that holds a repository', request: { address: clone.folder, folder: clone.folder } },
        { what: 'a folder that is no whole path', request: { address: clone.folder, folder: 'cloned' } },
      ];
      for (const { what, request } of clones) {
        const answer = await wire.call(Projects.method.clone, request).catch(error => error);
        if (!(answer instanceof Refused)) {
          throw new Error(`A clone with ${what} was not refused.`);
        }
        equal(await told(), asIs, `what git says after a clone with ${what}`);
        equal(
          [into, join(program.home, 'written')].filter(path => existsSync(path)).join(', '),
          '',
          `what a clone with ${what} wrote`,
        );
      }
    } finally {
      wire.close();
    }
  },
);

/* ---- the third part: the files ------------------------------------------------------------------------------------ */

await probe(
  'a file outside the project is neither read nor written, a link names nothing that runs or leads out, and opening a repository runs nothing it names',
  async () => {
    const SECRET = 'What no page is to read.';
    const forward = path => path.replaceAll('\\', '/');
    /* a clone with a project in a folder of it; beside the project a file of the clone, and beside the clone a folder
       the project has a link in the file system to */
    const linked = await makeClone(program.home, 'linked');
    const aside = join(program.home, 'aside');
    await mkdir(aside);
    await writeFile(join(aside, 'secret.md'), SECRET + '\n');
    /* a project is there and in what git keeps, so that a link to either is refused for where it is and nothing else */
    const project = 'id: aside\nname: "Aside"\nkind: adp/structure-solution@0.0.1\n';
    await writeFile(join(aside, '.adp'), project);
    await writeFile(join(linked.folder, '.git', '.adp'), project);
    await writeFile(join(linked.folder, 'outside.md'), SECRET + '\n');
    await writeFile(join(linked.inner, 'inside.md'), '# Inside the project\n');
    await symlink(aside, join(linked.inner, 'out'), 'junction');
    /* and one beside the project: a root folder in the project's own folder leads back to it, which is refused too */
    await symlink(aside, join(linked.folder, 'beside'), 'junction');
    /* a link to a file takes a right a person on Windows may not have */
    const away = await symlink(join(aside, 'secret.md'), join(linked.inner, 'away.md'), 'file').then(
      () => true,
      () => false,
    );
    /* what the repository names to be run: when its state is read, and when something is checked out */
    const ran = join(program.home, 'ran.txt');
    const written = join(program.home, 'written');
    const monitor = join(program.home, 'monitor.sh');
    await writeFile(monitor, `#!/bin/sh\necho ran >> "${forward(ran)}"\n`);
    await chmod(monitor, 0o755);
    linked.git('config', 'core.fsmonitor', forward(monitor));
    await mkdir(join(linked.folder, '.git', 'hooks'), { recursive: true });
    for (const hook of ['post-checkout', 'post-index-change', 'reference-transaction']) {
      await writeFile(join(linked.folder, '.git', 'hooks', hook), `#!/bin/sh\necho ${hook} >> "${forward(ran)}"\n`);
      await chmod(join(linked.folder, '.git', 'hooks', hook), 0o755);
    }
    const index = () => readFile(join(linked.folder, '.git', 'index'));
    const before = await index();
    const nothingRan = what => {
      for (const path of [ran, written]) {
        if (existsSync(path)) {
          throw new Error(`${what} ran what a repository or a page named: ${path} is there.`);
        }
      }
    };

    const { wire, Identity, Projects, Solution, Content, Status, Git, Refused } = await connection(program);
    try {
      await wire.call(Identity.method.createAccount, {
        name: 'Another probe',
        email: 'another-probe@example.test',
        password: newPassword(),
        startCode: program.startCode,
      });
      /* opening and browsing: the hierarchy, what is wrong, what git says, its log */
      const { project } = await wire.call(Projects.method.add, { folder: linked.folder, root: 'examples/charging' });
      const projectId = project.id;
      await wire.call(Projects.method.open, { projectId });
      const { rootId } = await wire.call(Solution.method.read, { projectId });
      await wire.call(Status.method.read, { projectId });
      await wire.call(Git.method.read, { projectId });
      await wire.call(Git.method.log, { projectId });
      await wire.call(Content.method.readFile, { projectId, ownerId: rootId, path: '.adp' });
      nothingRan('Opening and browsing');
      equal(before.equals(await index()), true, 'whether the index of the repository is as it was after browsing');

      /* a file outside the project: by a path that climbs, a whole path, git's own folder, and a link that leads out */
      const paths = [
        '../../outside.md',
        '../../.git/config',
        'out/../../../outside.md',
        resolve(linked.folder, 'outside.md'),
        resolve(aside, 'secret.md'),
        forward(resolve(aside, 'secret.md')),
        'out/secret.md',
        'out\\secret.md',
        ...(away ? ['away.md'] : []),
      ];
      const asIs = async () =>
        [
          await readFile(join(aside, 'secret.md'), 'utf8'),
          await readFile(join(linked.folder, 'outside.md'), 'utf8'),
          await readFile(join(linked.folder, '.git', 'config'), 'utf8'),
          /* as a terminal says it, without what the repository names to be run: that is the program's to leave alone */
          linked.git(
            '-c',
            'core.fsmonitor=false',
            '-c',
            `core.hooksPath=${forward(aside)}`,
            'status',
            '--porcelain',
            '--untracked-files=all',
          ),
        ].join('\n');
      const was = await asIs();
      const refused = async (what, method, request) => {
        const answer = await wire.call(method, { projectId, ...request }).catch(error => error);
        if (!(answer instanceof Refused)) {
          throw new Error(`${what} was not refused: ${JSON.stringify(answer).slice(0, 300)}`);
        }
        equal(await asIs(), was, `the files after ${what}`);
      };
      /* what is answered holds nothing of what is outside, and no commit */
      const nothingOf = async (what, method, request) => {
        const answer = await wire.call(method, { projectId, ...request }).catch(error => error);
        if (!(answer instanceof Refused) && (JSON.stringify(answer).includes(SECRET) || answer.commits?.length)) {
          throw new Error(`${what} says what is outside: ${JSON.stringify(answer).slice(0, 300)}`);
        }
        equal(await asIs(), was, `the files after ${what}`);
      };
      /* a file that is asked for as text is refused, or shows as a file that is not read, with the words for why */
      const notRead = async (what, request) => {
        const answer = await wire.call(Content.method.readFile, { projectId, ...request }).catch(error => error);
        if (
          !(answer instanceof Refused) &&
          (answer.text || !answer.notText || JSON.stringify(answer).includes(SECRET))
        ) {
          throw new Error(`${what} was read: ${JSON.stringify(answer).slice(0, 300)}`);
        }
      };
      for (const path of paths) {
        const file = { itemId: rootId, path };
        await notRead(`"${path}"`, { ownerId: rootId, path });
        await refused(`writing "${path}"`, Content.method.writeFile, { ownerId: rootId, path, text: 'Written.\n' });
        /* Save As in a browser: the bytes of a file, and what a folder holds */
        await refused(`the bytes of "${path}"`, Content.method.readBytes, { ownerId: rootId, path });
        await nothingOf(`the files under "${path}"`, Content.method.listFiles, { ownerId: rootId, path });
        /* a link in the file system that leads out is to git the path it leads to and nothing behind it: of a file
           that is one there is that path and no commit, and of a file behind one there is nothing at all */
        const link = path === 'away.md';
        await (link ? nothingOf : refused)(`the difference of "${path}"`, Git.method.diff, { file });
        await (link || path === 'out/secret.md' ? nothingOf : refused)(
          `the history of "${path}"`,
          Git.method.fileHistory,
          { file },
        );
        await refused(`who wrote "${path}"`, Git.method.annotate, { file });
      }

      /* a link a page asks for: an address that runs a command, reads as an option or holds a password, a branch that
         reads as an option, and a root folder above its repository, in git's own folder, or behind a link in the file
         system that leads out */
      const links = [
        {
          what: 'an address that runs a command',
          to: { repository: `ext::sh -c touch% ${forward(written)}`, ref: 'main' },
        },
        {
          what: 'an address that is an option',
          to: { repository: `--upload-pack=touch ${forward(written)}`, ref: 'main' },
        },
        {
          what: 'an address with a password',
          to: { repository: `https://probe:${newPassword()}@127.0.0.1:9/x.git`, ref: 'main' },
        },
        { what: 'a folder that is written from where somebody stands', to: { repository: '../probed', ref: 'main' } },
        { what: 'a branch that is an option', to: { repository: '.', ref: `--upload-pack=touch ${forward(written)}` } },
        { what: 'a branch that names a file to write', to: { repository: '.', ref: `--output=${forward(written)}` } },
        { what: 'a root folder above the repository', to: { repository: '.', root: '../aside' } },
        { what: 'a root folder that is a whole path', to: { repository: '.', root: forward(aside) } },
        { what: 'a root folder in what git keeps', to: { repository: '.', root: '.git' } },
        { what: 'a root folder behind a link that leads out', to: { repository: '.', root: 'beside' } },
      ];
      for (const { what, to } of links) {
        await refused(`a link with ${what}`, Solution.method.link, { parentId: rootId, name: 'Probe', ...to });
        nothingRan(`A link with ${what}`);
      }

      /* a link a file of the repository says, as somebody else's clone may hold one: it is an error, and nothing
         runs */
      const said = [
        ['runs', `ext::sh -c touch% ${forward(written)}`],
        ['option', `--upload-pack=touch ${forward(written)}`],
        ['above', '.', '../aside'],
        ['behind', '.', 'beside'],
      ];
      const children = said.map(([folder]) => `  - { id: ${folder}0000, folder: ${folder} }`).join('\n');
      for (const [folder, repository, root] of said) {
        await mkdir(join(linked.inner, folder));
        await writeFile(
          join(linked.inner, folder, '.adp'),
          `id: ${folder}0000\nname: "${folder}"\nkind: adp/structure-link@0.0.1\nlink:\n  repository: "${repository}"\n` +
            (root ? `  root: ${root}\n` : '  ref: main\n'),
        );
      }
      await writeFile(
        join(linked.inner, '.adp'),
        (await readFile(join(linked.inner, '.adp'), 'utf8')) + `children:\n${children}\n`,
      );
      const deadline = Date.now() + 8000;
      let wrong = [];
      while (Date.now() < deadline) {
        wrong = (await wire.call(Status.method.read, { projectId })).problems.filter(one => one.code === 'link');
        if (wrong.length === said.length) {
          break;
        }
        await new Promise(done => setTimeout(done, 100));
      }
      equal(wrong.length, said.length, 'how many links a file of the repository says that are errors');
      for (const one of wrong) {
        if (!one.message.includes('is a link that cannot be followed.')) {
          throw new Error(`A link that cannot be followed says: ${one.message}`);
        }
      }
      const items = (await wire.call(Solution.method.read, { projectId })).items;
      equal(items.filter(item => item.fromLink).length, 0, 'how many items show under links that lead nowhere');
      nothingRan('A link a file of the repository says');
      console.log(
        `      tried ${paths.length * 5} calls on files, ${links.length} links and ${said.length} links of a file`,
      );
    } finally {
      wire.close();
    }
  },
);

await probe(
  'the one place that runs git runs what its table has: an option in the place of a value, and another action, are refused',
  async () => {
    const out = 'test/out/e2e/probe-git.mjs';
    await build({
      /* a module is read by its name as its .ts file, a template only by its extension (README, Templates) */
      resolveExtensions: ['.ts', '.tsx', '.mjs', '.js', '.json'],
      stdin: {
        contents: `export { runGit, GitRefused } from './src/core/git/program/run';
          export { Refused } from './src/core/storage/backend';`,
        resolveDir: '.',
        loader: 'ts',
      },
      outfile: out,
      bundle: true,
      packages: 'external',
      platform: 'node',
      format: 'esm',
      target: 'node22',
      logLevel: 'warning',
    });
    const { runGit, GitRefused, Refused } = await import(pathToFileURL(resolve(out)).href);
    const before = await told();
    /* the table answers a row it has, so what follows is refused for what it asks */
    equal((await runGit(clone.folder, 'version')).out.startsWith('git version'), true, 'git answers its version');
    const tries = [
      ['a ref that is an option', 'switch', '--orphan'],
      ['a ref with an option after it', 'switch', 'main --force'],
      ['a ref that is a flag', 'branch', '-D', 'main'],
      ['a ref that names a file to write', 'log', 1, 0, '--output=' + join(clone.folder, 'written'), ''],
      ['a commit that is an option', 'show', '--all', ''],
      ['a commit that is an option to reset', 'reset', 'hard', '--recurse-submodules'],
      ['a way to reset the table does not have', 'reset', '--hard', 'HEAD'],
      /* a path stands after the --, where git reads no option: it is a file of that name, and there is none */
      ['a path that is an option', 'add', ['--all']],
      ['a path above the repository', 'add', ['../outside']],
      ['a path into what git keeps', 'restore', ['.git/config']],
      ['a path that is a pattern of git', 'restore', [':(top)']],
      ['a count that is an option', 'log', '--all', 0, '', ''],
      ['a remote that is an option', 'fetch', '--upload-pack=touch written'],
      ['an address that runs a command', 'clone', 'ext::sh -c touch% written', join(program.home, 'cloned')],
      ['an address that is an option', 'clone', '--upload-pack=touch written', join(program.home, 'cloned')],
      ['an address with a password', 'clone', 'https://a:b@127.0.0.1:9/x.git', join(program.home, 'cloned')],
      ['a branch of a clone that is an option', 'clone', clone.folder, join(program.home, 'cloned'), '--mirror'],
      ['an action the table does not have', 'config', 'core.sshCommand', 'touch written'],
      ['another action the table does not have', 'gc'],
      ['an action with options of its own', 'status --ignored', ''],
      ['an action that is no row', 'constructor'],
      ['no action', ''],
    ];
    for (const [what, ...asked] of tries) {
      const answer = await runGit(clone.folder, ...asked).catch(error => error);
      if (!(answer instanceof Refused || answer instanceof GitRefused)) {
        throw new Error(`${what} was not refused: ${JSON.stringify(asked)}`);
      }
      equal(await told(), before, `what git says after ${what}`);
    }
    console.log(`      tried ${tries.length} calls of git`);
  },
);

await program.stop();
console.log(failed ? `\n${failed} of ${ran} probes failed.` : `\nAll ${ran} probes were refused as they should be.`);
process.exit(failed ? 1 : 0);
