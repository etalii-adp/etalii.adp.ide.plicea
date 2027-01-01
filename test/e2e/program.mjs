/* The program for the tests that run on it: started as a person starts it, from the built file, with the folders of
   the system pointed at a folder the test owns, so that nothing of the person who runs the tests is read or written.
   Beside it: a clone to open, what a person types on the sign-in page, and a connection that speaks to the program as
   a page does. */
import '../temp-folder.mjs';
import { build } from 'esbuild';
import { toolSources } from '../../scripts/tools.mjs';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { WebSocket } from 'ws';
import { parse } from 'yaml';
import { copyOwn } from '../../scripts/own-files.mjs';
import { errorsTo, pageDrawn } from './page.mjs';

export const PROGRAM = resolve('dist/workspace/adp-workspace.mjs');

/* a password nobody knew before this run, with letters a keyboard has */
export const newPassword = () => 'pw-' + randomBytes(12).toString('base64url');

/* the folders of the system as the program finds them under a home of the test, on whatever system this is */
export function systemOf(home) {
  const env = {
    HOME: home,
    USERPROFILE: home,
    LOCALAPPDATA: join(home, 'local'),
    APPDATA: join(home, 'roaming'),
    XDG_DATA_HOME: join(home, 'data'),
    XDG_CONFIG_HOME: join(home, 'config'),
  };
  if (process.platform === 'win32') {
    return { env, data: join(env.LOCALAPPDATA, 'EtAlii', 'ADP'), settings: join(env.APPDATA, 'EtAlii', 'ADP') };
  }
  if (process.platform === 'darwin') {
    return {
      env,
      data: join(home, 'Library', 'Application Support', 'EtAlii', 'ADP'),
      settings: join(home, 'Library', 'Preferences', 'EtAlii', 'ADP'),
    };
  }
  return { env, data: join(env.XDG_DATA_HOME, 'etalii-adp'), settings: join(env.XDG_CONFIG_HOME, 'etalii-adp') };
}

/* a folder of the test that the program takes for the person's own */
export const newHome = async () => realpath(await mkdtemp(join(tmpdir(), 'adp-program-')));

/* what the administrator of a test's program signs in with: a text of the test, and nobody's password */
export const ADMIN = { name: 'administrator', password: 'pw-of-the-test-administrator' };

/* Starts the program and waits until it said where it is. A program that was never set up is set up at once, as its
   administrator would at the administration portal (spec 101), so that the user portal a test works on is open;
   setUp: false leaves it as it started, for a test of the set-up itself. home is given to start it again on what it
   kept, and env what it finds around it beside what a test's home is. run is a script that starts the program in the place of the
   program itself, as "npm run service" does, and within how long it may take to say where it is, in milliseconds:
   such a script may build first. */
export async function startProgram({ home, args = [], env = {}, run, within = 15000, setUp = true } = {}) {
  if (!run && !existsSync(PROGRAM)) {
    throw new Error(`${PROGRAM} is not built. Run npm run build first.`);
  }
  home ??= await newHome();
  const system = systemOf(home);
  const child = spawn(process.execPath, [run ?? PROGRAM, '--no-open', ...args], {
    cwd: home,
    env: { ...process.env, ...system.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
    /* a script that starts the program stands before it, and stopping takes both: they are a group of their own */
    detached: !!run && process.platform !== 'win32',
  });
  let output = '';
  let stopping = false;
  const ended = new Promise(done => child.once('exit', done));
  const said = new Promise((done, failed) => {
    const read = chunk => {
      output += chunk;
      if (output.includes('Stop with Ctrl+C')) {
        done();
      }
    };
    child.stdout.setEncoding('utf8').on('data', read);
    child.stderr.setEncoding('utf8').on('data', read);
    child.once('exit', code => {
      failed(new Error(`The program stopped with ${code}: ${output}`));
    });
    setTimeout(() => {
      failed(new Error('The program did not start in time: ' + output));
    }, within).unref();
  });
  try {
    await said;
  } catch (error) {
    /* one that did not start in time is stopped, or it would go on after the tests, with all it holds in memory */
    child.kill();
    throw error;
  }
  /* set up, it says where the user portal and the administration portal are; not set up, where it is set up */
  const admin = /(?:Admin|Set up)\s+(http:\/\/\S+)/.exec(output)?.[1];
  const wasSetUp = /Open\s+http/.test(output);
  /* not set up, the user portal is where --port says, or where the set-up is */
  const asked = args.includes('--port') ? `http://127.0.0.1:${args[args.indexOf('--port') + 1]}/` : undefined;
  const url = /(?:Open|Users)\s+(http:\/\/\S+)/.exec(output)?.[1] ?? asked ?? admin?.replace(/admin\/$/, '');
  const startCode = /Start code\s+([A-Z0-9]{4}-[A-Z0-9]{4})/.exec(output)?.[1];
  if (!url || !admin || !startCode) {
    throw new Error('The program did not say where it is: ' + output);
  }
  if (!wasSetUp && setUp) {
    const { wire, Admin } = await connection({ port: Number(new URL(admin).port) }, '', undefined, ADMIN_STORAGE);
    await wire.call(Admin.method.setUp, { ...ADMIN, startCode, folder: join(system.data, 'data') });
    wire.close();
  }
  return {
    url,
    /* the address of the administration portal, and whether the program said it was set up when it started */
    admin,
    wasSetUp,
    port: Number(new URL(url).port),
    startCode,
    home,
    data: system.data,
    settings: system.settings,
    /* everything the program wrote to its output so far */
    output: () => output,
    /* asked a second time, as by a test that stopped it itself and stops it again where it ends, it is stopped
       already: the group is gone by then, and a signal to it would be refused */
    stop: async () => {
      if (!stopping) {
        stopping = true;
        if (!run) {
          child.kill();
        } else if (process.platform === 'win32') {
          spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
        } else {
          process.kill(-child.pid);
        }
      }
      await ended;
    },
  };
}

/* A clone with a project at its root and another in a folder of it, each committed, so that git says of anything
   written into it afterwards that it changed. */
export async function makeClone(home, name = 'clone') {
  const folder = join(home, name);
  const solution = title =>
    `id: ${title.toLowerCase().replace(/\W+/g, '-')}\nname: "${title}"\nkind: adp/structure-solution@0.0.1\n`;
  await mkdir(join(folder, 'examples', 'charging'), { recursive: true });
  await writeFile(join(folder, '.adp'), solution('Web Shop'));
  await writeFile(join(folder, 'examples', 'charging', '.adp'), solution('Charging Plan'));
  const git = (...args) =>
    execFileSync('git', ['-c', 'user.name=A test', '-c', 'user.email=test@example.test', ...args], {
      cwd: folder,
      encoding: 'utf8',
    });
  git('init', '--quiet', '--initial-branch=main');
  git('add', '.');
  git('commit', '--quiet', '-m', 'Two projects');
  return { folder, inner: join(folder, 'examples', 'charging'), git };
}

/* git in a folder, as somebody who is nobody in particular types it in a terminal */
export const gitIn =
  folder =>
  (...args) =>
    execFileSync(
      'git',
      ['-c', 'user.name=A test', '-c', 'user.email=test@example.test', '-c', 'core.autocrlf=false', ...args],
      { cwd: folder, encoding: 'utf8' },
    );
/* makes a folder a clone with everything in it committed on main */
export function committed(folder) {
  const git = gitIn(folder);
  git('init', '--quiet', '--initial-branch=main');
  git('add', '.');
  git('commit', '--quiet', '-m', 'As it was written');
  return git;
}
/* the applications of Atlas Platform, each a folder beside it that a link of it leads to as it is checked out */
export const APPLICATIONS = parse(await readFile('examples/examples.yaml', 'utf8')).examples.find(
  example => example.folder === 'atlas-platform',
).repositories;
/* takes the links to the applications beside Atlas Platform out of a copy of it */
export async function withoutApplications(folder, applications) {
  const level = join(folder, 'applications', '.adp');
  const text = await readFile(level, 'utf8');
  await writeFile(level, text.slice(0, text.indexOf('children:')));
  for (const one of applications) {
    await rm(join(folder, 'applications', one), { recursive: true });
  }
}
/* A copy of one of the examples of the repository, as a clone of its own. The repositories the example has beside it,
   as Atlas Platform's applications, are each a clone beside it, and its links lead there, as the New Project wizard
   makes them; `beside` is their git by their folder's name. With `alone`, for a test of one repository, the clone has
   none beside it and no link to one. */
export async function cloneOfExample(home, name, { alone = false } = {}) {
  const folder = join(home, name);
  /* the files the repository has of it, and not what opening or building it where it lies left beside them */
  await copyOwn(join('examples', name), folder);
  const { examples } = parse(await readFile('examples/examples.yaml', 'utf8'));
  const beside = {};
  const repositories = examples.find(example => example.folder === name)?.repositories ?? [];
  if (alone) {
    if (repositories.length) {
      await withoutApplications(folder, repositories);
    }
    return { folder, git: committed(folder), beside };
  }
  for (const one of repositories) {
    await copyOwn(join('examples', one), join(home, one));
    beside[one] = committed(join(home, one));
    const link = join(folder, 'applications', one, '.adp');
    await writeFile(
      link,
      (await readFile(link, 'utf8')).replace(`repository: "."\n  root: examples/${one}`, `repository: "../${one}"`),
    );
  }
  return { folder, git: committed(folder), beside };
}
/* every file and folder under a folder with the moment it was last changed, by its path */
export async function moments(folder, under = '') {
  const found = {};
  for (const entry of await readdir(join(folder, under), { withFileTypes: true })) {
    if (entry.name === '.git') {
      continue;
    }
    const path = under ? `${under}/${entry.name}` : entry.name;
    found[path] = (await stat(join(folder, path))).mtimeMs;
    if (entry.isDirectory()) {
      Object.assign(found, await moments(folder, path));
    }
  }
  return found;
}

/* every file under a folder, by its path */
export async function filesUnder(folder) {
  const found = [];
  for (const entry of await readdir(folder, { withFileTypes: true }).catch(() => [])) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) {
      found.push(...(await filesUnder(path)));
    } else {
      found.push(path);
    }
  }
  return found;
}
/* the files under a folder that hold one of the texts, as it is or in a form it is commonly written in */
export async function filesHolding(folder, texts) {
  const forms = texts.flatMap(text => [
    Buffer.from(text),
    Buffer.from(Buffer.from(text).toString('base64')),
    Buffer.from(Buffer.from(text).toString('hex')),
    Buffer.from(encodeURIComponent(text)),
  ]);
  const found = [];
  for (const file of await filesUnder(folder)) {
    const bytes = await readFile(file);
    if (forms.some(form => bytes.includes(form))) {
      found.push(file);
    }
  }
  return found;
}

/* a page of a browser on the program, which fails its test when it throws or logs an error */
export async function newPage(context, errors) {
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  /* a WebSocket the program closed on a sign-out is no error of the page */
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  return page;
}
/* a page is ready once its scripts drew and wired it: it shows a moment after it loaded whether they did or not */
export const ready = pageDrawn;
export const onPage = async (page, name) => {
  await page.waitForURL(new RegExp(`/${name}/(index\\.html)?([?#].*)?$`));
  await ready(page);
};
export const open = async (page, program, path) => {
  await page.goto(program.url + path);
};

/* The administration portal with its administrator signed in: the data folder shows in the shell of the IDE page, whose
   project widget says where the folder is once every part is mounted. Gives that folder. */
export async function adminOpen(page) {
  await page.waitForSelector('#v-ide:not([hidden]) #w-proj[title]');
  return page.getAttribute('#w-proj', 'title');
}
/* an entry of a menu of the title bar, there and at the IDE page */
export async function menuEntry(page, menu, entry) {
  await page.locator(`#menus [data-m="${menu}"]`).click();
  await page.locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${entry}")`) }).click();
}

/* what a person does on the sign-in page */
export async function createAccount(page, { name, email, password, code, keep = false }) {
  if (!(await page.locator('#createForm').isVisible())) {
    await page.click('[data-step=createForm]');
  }
  await page.fill('#cr-name', name);
  await page.fill('#cr-email', email);
  await page.fill('#cr-pw', password);
  if (code !== undefined) {
    await page.fill('#cr-code', code);
  }
  await page.setChecked('#cr-keep', keep);
  await page.click('#createForm [type=submit]');
}
/* Signs in on the sign-in page. */
export async function signIn(page, { email, password, keep = false }) {
  await page.fill('#lg-email', email);
  await page.fill('#lg-pw', password);
  await page.setChecked('#lg-keep', keep);
  await page.click('#loginForm [type=submit]');
}
/* opens a folder as a project, from the project overview */
export async function openFolder(page, folder, root = '') {
  await page.click('button:text-is("Open")');
  await page.fill('#of-folder', folder);
  await page.fill('#of-root', root);
  await page.click('.dlg .btn.pri');
}
/* A person who made an account on the program, with a folder open as a project in the IDE: the folder itself, or
   the root folder that is named in it. */
export async function inIde(page, program, folder, person = {}, root = '') {
  await open(page, program, 'login/');
  await onPage(page, 'login');
  await createAccount(page, {
    name: 'Dana Lee',
    email: 'dana@example.test',
    password: newPassword(),
    code: program.startCode,
    ...person,
  });
  await onPage(page, 'projects');
  await openFolder(page, folder, root);
  await page.locator('.pj-row').first().dblclick();
  await onPage(page, 'ide');
}
export const projectNames = page => page.locator('#pj-list .pj-row b').allTextContents();
/* the token of the sign-in a page holds, and where it is kept */
export const tokenOf = page =>
  page.evaluate(() => ({
    tab: sessionStorage.getItem('plicea-session'),
    browser: localStorage.getItem('plicea-session'),
  }));

/* A connection to the program as a page of it makes one: a WebSocket from the program's own address, with the calls
   of the contract. The token is that of a sign-in the test made. carried, where it is given, gets every message the
   program sent over it, as its bytes. */
let wire = null;
export const ADMIN_STORAGE = '/admin/storage';
/* A connection to a program over its wire, as a page has it, built once. */
export async function connection(
  program,
  token = '',
  origin = `http://127.0.0.1:${program.port}`,
  storage = '/storage',
  carried = undefined,
) {
  const out = 'test/out/e2e/program-wire.mjs';
  if (!wire) {
    await build({
      /* a module is read by its name as its .ts file, a template only by its extension (README, Templates) */
      resolveExtensions: ['.ts', '.tsx', '.mjs', '.js', '.json'],
      stdin: {
        contents: `import './test/unit/tools-given';
          export { Wire } from './src/core/service/backends/wire/client';
          export { Refused } from './src/core/storage/backend';
          export { Identity } from './src/core/storage/gen/adp/storage/v1/identity_pb';
          export { Admin, AdminState } from './src/core/storage/gen/adp/storage/v1/admin_pb';
          export { Projects } from './src/core/storage/gen/adp/storage/v1/projects_pb';
          export { Solution } from './src/core/storage/gen/adp/storage/v1/solution_pb';
          export { Content } from './src/core/storage/gen/adp/storage/v1/content_pb';
          export { Status } from './src/core/storage/gen/adp/storage/v1/status_pb';
          export { Git } from './src/core/storage/gen/adp/storage/v1/git_pb';`,
        resolveDir: '.',
        loader: 'ts',
      },
      outfile: out,
      bundle: true,
      plugins: [toolSources()],
      packages: 'external',
      platform: 'node',
      format: 'esm',
      target: 'node22',
      logLevel: 'warning',
    });
    wire = await import(pathToFileURL(resolve(out)).href);
  }
  const { Wire, Refused, Identity, Admin, AdminState, Projects, Solution, Content, Status, Git } = wire;
  const made = new Wire(
    'test',
    () => {
      const ws = new WebSocket(`ws://127.0.0.1:${program.port}${storage}`, { origin });
      ws.binaryType = 'nodebuffer';
      const socket = {
        send: data => {
          ws.send(data);
        },
        close: () => {
          ws.close();
        },
        onopen: null,
        onmessage: null,
        onclose: null,
      };
      ws.on('open', () => socket.onopen?.());
      ws.on('message', data => {
        carried?.push(Buffer.from(data));
        socket.onmessage?.(new Uint8Array(data));
      });
      ws.on('close', () => socket.onclose?.());
      ws.on('error', () => socket.onclose?.());
      return socket;
    },
    { limitMs: 5000, retryMs: [50], pingMs: 0, session: () => token },
  );
  return { wire: made, Refused, Identity, Admin, AdminState, Projects, Solution, Content, Status, Git };
}

/* runs the tests of one file, each on a browser of its own, and says how they went */
export function runner(browser) {
  let failed = 0;
  let ran = 0;
  const only = process.argv[2];
  return {
    async test(name, run) {
      if (only && !name.includes(only)) {
        return;
      }
      ran++;
      const errors = [];
      const started = Date.now();
      /* a browser of its own: what one test keeps is not there for the next */
      const contexts = [];
      const another = async () => {
        const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
        contexts.push(context);
        return context;
      };
      try {
        await run({ another, errors });
        if (errors.length) {
          throw new Error(errors.join('; '));
        }
        console.log(`ok    ${name} (${((Date.now() - started) / 1000).toFixed(1)} s)`);
      } catch (e) {
        failed++;
        console.log(`FAIL  ${name}\n      ${String(e.message).split('\n').slice(0, 8).join('\n      ')}`);
        if (process.env.TRACE) {
          console.log(String(e.stack));
        }
      }
      for (const context of contexts) {
        await context.close();
      }
    },
    done(what) {
      console.log(failed ? `\n${failed} of ${ran} ${what} failed.` : `\nAll ${ran} ${what} passed.`);
      return failed ? 1 : 0;
    },
  };
}
export const assert = (ok, what) => {
  if (!ok) {
    throw new Error(what);
  }
};
export const equal = (actual, expected, what) => {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${what}: ${JSON.stringify(actual)} where ${JSON.stringify(expected)} was expected`);
  }
};
