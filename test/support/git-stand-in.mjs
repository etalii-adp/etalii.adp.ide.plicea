/* A stand-in of GitHub's git service for the tests (etalii.adp spec 105, research R10): a bare copy of a repository
   the test names, served over git's smart HTTP protocol by `git http-backend` (part of git, which the tests need
   anyway) behind a small Node server on the loopback, at the same path GitHub serves Plicea's repository at. Like
   GitHub, it hands out any commit reachable from a branch by its id. `block(true)` makes it drop every connection, as
   an unreachable GitHub would. No test reaches GitHub. */
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** The path GitHub serves Plicea's repository at; src/collaboration-relay/handler.ts passes on only this one. */
export const REPOSITORY_PATH = '/etalii-adp/etalii.adp.ide.plicea.git';

const git = (cwd, ...args) => {
  const done = spawnSync('git', args, { cwd, encoding: 'utf8' });
  if (done.status !== 0) {
    throw new Error(`git ${args.join(' ')}: ${done.stderr}`);
  }
  return done.stdout.trim();
};

/* `git http-backend` answers as a CGI program: header lines, an empty line, the body */
function answer(response, output) {
  let end = output.indexOf('\r\n\r\n');
  let gap = 4;
  if (end < 0) {
    end = output.indexOf('\n\n');
    gap = 2;
  }
  const head = output.subarray(0, end).toString('latin1');
  const headers = {};
  let status = 200;
  for (const line of head.split(/\r?\n/)) {
    const colon = line.indexOf(':');
    const name = line.slice(0, colon).trim();
    const value = line.slice(colon + 1).trim();
    if (name.toLowerCase() === 'status') {
      status = Number(value.split(' ')[0]);
    } else {
      headers[name] = value;
    }
  }
  response.writeHead(status, headers);
  response.end(output.subarray(end + gap));
}

/**
 * Serves a bare copy of the repository at `from` (a folder with a working tree or a bare one).
 * @returns {Promise<{url: string, bare: string, requests: Array<{method: string, path: string, headers: object}>,
 *   block(on: boolean): void, update(): void, close(): Promise<void>}>}
 */
export async function startGitStandIn(from) {
  const root = mkdtempSync(join(tmpdir(), 'git-stand-in-'));
  const bare = join(root, REPOSITORY_PATH);
  git(root, 'clone', '--quiet', '--bare', '--mirror', from, bare);
  git(bare, 'config', 'uploadpack.allowReachableSHA1InWant', 'true');
  git(bare, 'config', 'uploadpack.allowFilter', 'true');
  git(bare, 'config', 'http.uploadpack', 'true');
  git(bare, 'config', 'http.receivepack', 'false');
  let blocked = false;
  const requests = [];
  const server = createServer((request, response) => {
    if (blocked) {
      request.socket.destroy();
      return;
    }
    const url = new URL(request.url, 'http://stand-in');
    requests.push({ method: request.method, path: url.pathname + url.search, headers: { ...request.headers } });
    const backend = spawn('git', ['http-backend'], {
      env: {
        ...process.env,
        GIT_PROJECT_ROOT: root,
        GIT_HTTP_EXPORT_ALL: '1',
        PATH_INFO: url.pathname,
        QUERY_STRING: url.search.slice(1),
        REQUEST_METHOD: request.method,
        CONTENT_TYPE: request.headers['content-type'] ?? '',
        CONTENT_LENGTH: request.headers['content-length'] ?? '',
        HTTP_CONTENT_ENCODING: request.headers['content-encoding'] ?? '',
        GIT_PROTOCOL: request.headers['git-protocol'] ?? '',
        REMOTE_ADDR: '127.0.0.1',
      },
    });
    const output = [];
    backend.stdout.on('data', chunk => output.push(chunk));
    backend.on('close', () => {
      answer(response, Buffer.concat(output));
    });
    backend.on('error', () => response.writeHead(500).end());
    request.pipe(backend.stdin);
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const { port } = server.address();
  return {
    url: `http://127.0.0.1:${port}`,
    bare,
    requests,
    block: on => {
      blocked = on;
    },
    /** takes the newest state of `from` (a new publication) */
    update: () => git(bare, 'fetch', '--quiet', '--prune', from, '+refs/*:refs/*'),
    close: () =>
      new Promise(done => {
        server.closeAllConnections();
        server.close(() => {
          rmSync(root, { recursive: true, force: true });
          done();
        });
      }),
  };
}

/**
 * A stand-in of a hosting service that takes pushes (etalii.adp spec 106, T017, T019): an empty bare repository at
 * `path`, served over git's smart HTTP protocol, that answers only a request whose Basic credential's password is
 * `token`, and asks for one with 401 and WWW-Authenticate otherwise, as GitHub does.
 * @returns {Promise<{url: string, bare: string, requests: Array<{method: string, path: string, headers: object}>,
 *   close(): Promise<void>}>}
 */
export async function startHostingStandIn({ path, token, branch = 'main' }) {
  const root = mkdtempSync(join(tmpdir(), 'hosting-stand-in-'));
  const bare = join(root, path);
  spawnSync('git', ['init', '--quiet', '--bare', `--initial-branch=${branch}`, bare]);
  git(bare, 'config', 'http.receivepack', 'true');
  const requests = [];
  const server = createServer((request, response) => {
    const url = new URL(request.url, 'http://stand-in');
    requests.push({ method: request.method, path: url.pathname + url.search, headers: { ...request.headers } });
    const given = /^Basic (.+)$/.exec(request.headers.authorization ?? '');
    const password = given ? Buffer.from(given[1], 'base64').toString().split(':').slice(1).join(':') : '';
    if (password !== token) {
      request.resume();
      response.writeHead(401, { 'WWW-Authenticate': 'Basic realm="stand-in"', 'Content-Type': 'text/plain' });
      response.end('Invalid username or token.');
      return;
    }
    const backend = spawn('git', ['http-backend'], {
      env: {
        ...process.env,
        GIT_PROJECT_ROOT: root,
        GIT_HTTP_EXPORT_ALL: '1',
        PATH_INFO: url.pathname,
        QUERY_STRING: url.search.slice(1),
        REQUEST_METHOD: request.method,
        CONTENT_TYPE: request.headers['content-type'] ?? '',
        CONTENT_LENGTH: request.headers['content-length'] ?? '',
        HTTP_CONTENT_ENCODING: request.headers['content-encoding'] ?? '',
        GIT_PROTOCOL: request.headers['git-protocol'] ?? '',
        REMOTE_ADDR: '127.0.0.1',
        REMOTE_USER: 'visitor',
      },
    });
    const output = [];
    backend.stdout.on('data', chunk => output.push(chunk));
    backend.on('close', () => {
      answer(response, Buffer.concat(output));
    });
    backend.on('error', () => response.writeHead(500).end());
    request.pipe(backend.stdin);
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const { port } = server.address();
  return {
    url: `http://127.0.0.1:${port}`,
    bare,
    requests,
    close: () =>
      new Promise(done => {
        server.closeAllConnections();
        server.close(() => {
          rmSync(root, { recursive: true, force: true });
          done();
        });
      }),
  };
}
