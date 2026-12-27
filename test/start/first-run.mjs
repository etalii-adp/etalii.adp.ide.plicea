/* The instructions of the README, "Start a real workspace", followed from a computer that never ran it, and timed
   (spec 096, FR-045, SC-011): node test/start/first-run.mjs [--from <repository>] [--branch <name>] [--keep].

   In a folder of its own it clones the repository, goes to its folder, and types the commands of the
   instructions into the shell a person of this system types them into (PowerShell on Windows, sh elsewhere), with
   the folders of the system pointed at that folder, so that the program finds no account, no project and no build.
   In a browser it does what the instructions say:

   1. a repository of one's own that holds no project: the one command on its folder, the set-up of the
      administration portal, the first account with the start
      code, "New Project" into a new folder of that repository, and the project open in the IDE. That is what SC-011
      times, from the clone of the instructions on, and it has to stay under five minutes;
   2. the example: the command on examples/atlas-platform, signing in, and Atlas Platform open in the IDE.

   It says how long each part took, and fails where anything is refused, an error shows, or the first takes five
   minutes or more. The password is made for this run and typed only into the program on this computer.

   Each command gets "--no-open" added, and nothing else: the browser of this run opens the address the program
   would open the person's own browser on, which is left alone. */
import { execFileSync, spawn } from 'node:child_process';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { kindOf, row } from '../e2e/page.mjs';
import {
  adminOpen,
  committed,
  createAccount,
  menuEntry,
  newPage,
  newPassword,
  onPage,
  ready,
  signIn,
  systemOf,
} from '../e2e/program.mjs';
import { openEveryRow, settled } from '../e2e/tree.mjs';

const given = process.argv.slice(2);
const named = name => (given.includes(name) ? given[given.indexOf(name) + 1] : undefined);
const from = named('--from') ?? 'https://github.com/etalii-adp/etalii.adp.ide.plicea.git';
const branch = named('--branch');
const LIMIT = 5 * 60 * 1000;

const seconds = ms => (ms / 1000).toFixed(1) + ' s';
const timed = async (what, run) => {
  const started = Date.now();
  const result = await run();
  console.log(`${seconds(Date.now() - started).padStart(8)}  ${what}`);
  return result;
};

const folder = await realpath(await mkdtemp(join(tmpdir(), 'adp-first-run-')));
const system = systemOf(join(folder, 'home'));
const env = { ...process.env, ...system.env };
/* what npm tells a script it starts is not what a person's terminal has; how npm is set up on this computer is */
for (const name of Object.keys(env)) {
  if (/^(npm_(execpath|node_execpath|command|lifecycle_.*|package_.*)|INIT_CWD)$/.test(name)) {
    Reflect.deleteProperty(env, name);
  }
}

let program;
/* A command of the instructions, typed into the shell of this system in the concept's folder, until the program
   said where it is. What it starts is a group of its own, which is stopped as one. */
const start = (hosted, command) => {
  const typed = command + ' --no-open';
  const [shell, args] =
    process.platform === 'win32'
      ? ['powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', typed]]
      : ['sh', ['-c', typed]];
  program = spawn(shell, args, {
    cwd: hosted,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: process.platform !== 'win32',
  });
  let said = '';
  return new Promise((done, refused) => {
    const read = chunk => {
      said += chunk;
      if (!said.includes('Stop with Ctrl+C')) {
        return;
      }
      /* a program that was never set up says where it is set up, and nothing of the user portal yet */
      const url = /Open\s+(http:\/\/\S+)/.exec(said)?.[1];
      const setUp = /Set up\s+(http:\/\/\S+)/.exec(said)?.[1];
      const startCode = /Start code\s+([A-Z0-9]{4}-[A-Z0-9]{4})/.exec(said)?.[1];
      if ((url || setUp) && startCode) {
        done({ url, setUp, startCode, project: /^ {2}Project {5}(.*)$/m.exec(said)?.[1] ?? '' });
      }
    };
    program.stdout.setEncoding('utf8').on('data', read);
    program.stderr.setEncoding('utf8').on('data', read);
    program.once('exit', code => {
      refused(new Error(`"${command}" stopped with ${code}:\n${said}`));
    });
    setTimeout(() => {
      refused(new Error(`"${command}" did not start the program in time:\n${said}`));
    }, LIMIT).unref();
  });
};
const stop = async () => {
  if (program?.exitCode !== null) {
    return;
  }
  const ended = new Promise(done => program.once('exit', done));
  if (process.platform === 'win32') {
    try {
      execFileSync('taskkill', ['/pid', String(program.pid), '/t', '/f'], { stdio: 'ignore' });
    } catch {
      /* taskkill says it failed where a process under the shell ended by itself before it came to it: the others
         are stopped all the same, and what is waited for is the end of the shell */
    }
  } else {
    process.kill(-program.pid);
  }
  await ended;
};

/* the address the program opens the person's browser on */
const opens = started => `${started.url}login/#code=${started.startCode}`;
let browser;
let page;
let failed = '';
try {
  console.log(
    `${process.platform}, Node.js ${process.version}, ${execFileSync('git', ['--version'], { encoding: 'utf8' }).trim()}`,
  );
  /* what the person has before they start: a repository of their own, with something in it and no project */
  const own = join(folder, 'my-repository');
  await mkdir(join(own, 'src'), { recursive: true });
  await writeFile(join(own, 'README.md'), '# My repository\n');
  await writeFile(join(own, 'src', 'main.txt'), 'What the repository is for.\n');
  const git = committed(own);
  const person = { name: 'Dana Lee', email: 'dana@example.test', password: newPassword() };
  browser = await chromium.launch();
  const errors = [];
  page = await newPage(await browser.newContext({ viewport: { width: 1280, height: 800 } }), errors);
  page.setDefaultTimeout(60000);
  /* nothing went wrong: no message, no error of the page, and no row in the Problems once everything was looked at */
  const clean = async () => {
    await openEveryRow(page);
    await page.locator('[data-tw="problems"]').first().click();
    await settled(page);
    const said = [
      ...(await page.locator('.toast').allTextContents()),
      ...(await page.locator('[data-panel="problems"] .prb > button').allTextContents()),
      ...errors,
    ];
    if (said.length) {
      throw new Error('An error shows: ' + said.join('; '));
    }
  };

  console.log('\nA repository of your own');
  const began = Date.now();
  await timed('git clone', () =>
    execFileSync('git', ['clone', '--quiet', ...(branch ? ['--branch', branch] : []), from, 'etalii.adp.ide.plicea'], {
      cwd: folder,
      stdio: 'inherit',
    }),
  );
  const hosted = join(folder, 'etalii.adp.ide.plicea');
  /* A clone as the instructions make it has the branch develop, which the links of the example follow. One of another
     branch, which is how this is run before that branch is merged, is given it. */
  if (branch && branch !== 'develop') {
    execFileSync('git', ['branch', '--quiet', 'develop', 'origin/develop'], { cwd: hosted, stdio: 'inherit' });
  }
  const first = await timed('npm run service -- <the repository>, until the program says where it is', () =>
    start(hosted, `npm run service -- "${own}"`),
  );
  if (first.project) {
    throw new Error(`The program says it opens ${first.project}, in a repository with no project.`);
  }
  if (!first.setUp) {
    throw new Error('A program that was never started does not say where it is set up.');
  }
  await timed('the set-up, the first account, "New Project", until the project is open in the IDE', async () => {
    /* the set-up: a name and a password for the administrator, the start code from the address, the folder offered */
    await page.goto(`${first.setUp}#code=${first.startCode}`);
    await onPage(page, 'admin');
    const administrator = newPassword();
    await page.fill('#su-name', 'admin');
    await page.fill('#su-pw', administrator);
    await page.fill('#su-pw2', administrator);
    await page.click('#setUpForm [type=submit]');
    await adminOpen(page);
    await menuEntry(page, 'File', 'Open User Portal');
    await onPage(page, 'login');
    /* the start code is in its field, from the address */
    await createAccount(page, person);
    await onPage(page, 'projects');
    await page.locator('#pj-new').click();
    await page.waitForURL(/\/wizard\//);
    await ready(page);
    await (await kindOf(page, 'web')).click();
    while ((await page.locator('.wz-step.on').evaluate(step => step.lastChild.textContent)) !== 'Name and location') {
      await page.locator('.wz [data-next]').click();
    }
    await page.locator('#wz-name').fill('My Design');
    await page.locator('#wz-path').fill(join(own, 'design'));
    await page.locator('.wz [data-next]').click();
    /* where its repository goes: Not now (spec 106) */
    await page.locator('.wz [data-next]').click();
    await onPage(page, 'ide');
    await row(page, 'My Design').waitFor();
    await page.locator('#doc .card').first().waitFor();
    await clean();
  });
  const whole = Date.now() - began;
  console.log(`${seconds(whole).padStart(8)}  in all, of ${seconds(LIMIT)} at most`);
  if (whole >= LIMIT) {
    throw new Error("A project of a repository of one's own took five minutes or more.");
  }
  if (git('status', '--porcelain').trim() !== '?? design/') {
    throw new Error('The repository has other changes than the new project: ' + git('status', '--porcelain'));
  }
  await stop();

  console.log('\nThe example');
  const second = await timed('npm run service -- examples/atlas-platform, until the program says where it is', () =>
    start(hosted, 'npm run service -- examples/atlas-platform'),
  );
  if (!second.project) {
    throw new Error('The program does not say the project it opens.');
  }
  console.log(`          Project  ${second.project}`);
  await timed('signing in, until Atlas Platform is open in the IDE', async () => {
    await page.goto(opens(second));
    await onPage(page, 'login');
    await signIn(page, person);
    await onPage(page, 'ide');
    await row(page, 'Atlas Platform').waitFor();
    await page.locator('#doc .card').first().waitFor();
    await clean();
  });
} catch (error) {
  failed = String(error?.message ?? error);
  /* where the browser was, and what the page said there */
  const said = await page
    ?.locator('.toast, [role=alert]:visible, #cr-msg:visible, #lg-msg:visible')
    .allTextContents()
    .catch(() => []);
  if (page) {
    failed += `\n      at ${page.url()}${said?.length ? ', which says: ' + said.join('; ') : ''}`;
  }
} finally {
  await browser?.close();
  await stop().catch(() => undefined);
  if (!given.includes('--keep')) {
    await rm(folder, { recursive: true, force: true, maxRetries: 5 }).catch(() => undefined);
  }
}
if (failed) {
  console.log('\nFAIL  ' + failed);
} else {
  console.log('\nok    A computer that never ran it has a project of its own repository open, and the example.');
}
process.exit(failed ? 1 : 0);
