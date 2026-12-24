/* Starts the program: reads its arguments, listens, says in its own output where it is and what its start code is, and
   opens the browser there (contracts/workspace-service.md). A password, a sign-in and a file's content are never
   written to its output. */
import { spawn } from 'node:child_process';
import { stat } from 'node:fs/promises';
import { homedir, hostname } from 'node:os';
import { resolve } from 'node:path';
import { newShortGuid } from '../core/storage/ids';
import { StartCode } from '../core/service/workspace/accounts';
import { attachAdmin, makeAdmin } from '../core/service/workspace/admin/service';
import { SetUp } from '../core/service/workspace/admin/setup';
import { ADMIN_STORAGE_PATH, listen, STORAGE_PATH, type Listening, type Page, type Portal } from './http';
import { refOf } from '../core/service/workspace/where';
import { attach, makeWorkspace } from '../core/service/workspace/service';
import { startedOn } from '../core/service/workspace/stores/projects';
import { realCatalogue } from '../core/service/workspace/stores/catalogue';
import { deploymentOf, LOOPBACK, PUBLISHED_SHARED_VIEW, reachable } from '../core/service/workspace/deployment';
import { files, loopbackOf, networkOf, offerIo, processesOf } from '../tools/ide/ide-io/0.0.1/service/public';
import { callsOf } from '../tools/ide/ide-io/0.0.1/service/net';
import { offerToolCalls } from '../core/service/workspace/tool-calls';
import { offerToolWorkers } from '../core/service/workspace/tool-workers';
import { threads } from './tool-threads';
import { foldersOf, type Folders } from '../core/service/workspace/system';
import { knowVersionsIn, readGitPath, useGitPath } from '../core/git/program/executable';
import { VERSION } from '../core/service/version';
import { ProjectTools } from '../core/service/workspace/tool-loading';
import type { GivenTools } from '../core/loader/set';
import type { Statements } from '../core/loader/loaded';
import { present } from '../core/platform/present';

export interface Arguments {
  /* a folder in a clone: the project to open; the folder the program was started in where none is named */
  folder: string;
  /* the project's root folder, from the root of the repository */
  root: string;
  /* the port to listen on; 0 for the usual one, or the next that is free */
  port: number;
  /* the port of the administration portal; 0 for the first that is free after the user portal's */
  adminPort: number;
  /* whether the administration portal shares the port, and so the origin, of the user portal (--admin-on-user-port):
     its pages and the user portal's can then read each other's sign-in, so it is asked for by name alone */
  adminOnUserPort: boolean;
  /* whether the browser is opened */
  open: boolean;
}

export const USAGE = `Usage: node adp-workspace.mjs [folder] [--root <folder in the repository>] [--port <number>] [--admin-port <number> | --admin-on-user-port] [--no-open] [--tools <folder> [--tools-from <clone>]] | --version`;

/* the arguments as they were given, or the words for what is wrong with them */
export function parse(given: readonly string[]): Arguments | { error: string } {
  const parsed: Arguments = { folder: '', root: '', port: 0, adminPort: 0, adminOnUserPort: false, open: true };
  for (let i = 0; i < given.length; i++) {
    const argument = given[i];
    if (argument === '--no-open') {
      parsed.open = false;
    } else if (argument === '--admin-on-user-port') {
      parsed.adminOnUserPort = true;
    } else if (argument === '--root' || argument === '--port' || argument === '--admin-port') {
      const value = given[++i];
      if (value === undefined || value.startsWith('--')) {
        return { error: `${argument} needs a value.` };
      }
      if (argument === '--root') {
        parsed.root = value;
      } else {
        const port = Number(value);
        if (!Number.isInteger(port) || port < 1 || port > 65535) {
          return { error: `${value} is not a port. A port is a number from 1 to 65535.` };
        }
        if (argument === '--port') {
          parsed.port = port;
        } else {
          parsed.adminPort = port;
        }
      }
    } else if (argument.startsWith('--')) {
      return { error: `${argument} is not an argument of the program.` };
    } else if (parsed.folder) {
      return { error: `One folder is opened, and ${parsed.folder} and ${argument} are two.` };
    } else {
      parsed.folder = argument;
    }
  }
  if (parsed.adminPort && parsed.adminOnUserPort) {
    return {
      error:
        "The administration portal is on a port of its own or on the user portal's: give --admin-port or --admin-on-user-port, not both.",
    };
  }
  if (parsed.adminPort && parsed.adminPort === parsed.port) {
    return {
      error: `The administration portal is on a port of its own, so that the pages of the two portals are of two origins and neither reads the other's sign-in: name another port than ${parsed.port}, or give --admin-on-user-port.`,
    };
  }
  return parsed;
}

/* what the program writes when it has started, and nothing more unless something fails; project is the project it
   was started on, by its repository, its root folder and what is checked out, and nothing where it lists them */
export const banner = (url: string, startCode: string, project = '', admin = `${url}${ADMIN}`): string =>
  [
    'Plicea workspace',
    `  Open        ${url}`,
    `  Admin       ${admin}`,
    ...(project ? [`  Project     ${project}`] : []),
    `  Start code  ${startCode}   (asked for when an account is made or a password is set)`,
    `  Version     ${VERSION}`,
    '  Stop with Ctrl+C',
    '',
  ].join('\n');

/* what it writes while the administration portal is not set up: where that is done, and that the user portal waits
   (spec 101, contracts/admin-service.md, section 1) */
export const setUpBanner = (admin: string, startCode: string, project = '', users = ''): string =>
  [
    'Plicea workspace',
    `  Set up      ${admin}`,
    /* where the user portal will be, which is another port than the administration portal's unless asked otherwise */
    ...(users ? [`  Users       ${users}`] : []),
    /* the project it was started on, which opens for whoever signs in once the portal is set up */
    ...(project ? [`  Project     ${project}`] : []),
    `  Start code  ${startCode}   (asked for when the portal is set up, an account is made or a password is set)`,
    `  Version     ${VERSION}`,
    '  The user portal opens once the administration portal is set up.',
    '  Stop with Ctrl+C',
    '',
  ].join('\n');

/* what it writes where no git can be run, or the one it found will not do: the git views stay empty until then */
export const gitWarning = (problem: string): string =>
  [
    'Git cannot be run.',
    `  ${problem}`,
    '  Install it, or set its path, in the administration portal (Settings, Git), which installs it on Windows and macOS.',
    '',
  ].join('\n');

/* where the pages of the administration portal are, and the page a portal that is not set up answers with */
export const ADMIN = 'admin/';
export const OFFLINE = 'offline/index.html';
const isPage = (file: string): boolean => file.endsWith('.html');

/* The two portals of the program, from the files of its pages (research R5, R6). The user portal has every page but
   those under admin/, and until the program is set up each of its pages is the one that says so. The administration
   portal has the pages under admin/ and what they load; alone on a port, it has no page of the user portal. */
export function portalsOf(
  pages: (path: string) => Page | undefined,
  open: () => boolean,
  attach: { user: Portal['attach']; admin: Portal['attach'] },
): { user: Portal; admin: Portal; adminAlone: Portal } {
  return {
    user: {
      pages: file => {
        if (file.startsWith(ADMIN)) {
          return undefined;
        }
        if (isPage(file) && !open()) {
          const offline = pages(OFFLINE);
          return offline && { ...offline, status: 503 };
        }
        return pages(file);
      },
      storage: STORAGE_PATH,
      attach: attach.user,
    },
    admin: {
      pages: file => (file.startsWith(ADMIN) ? pages(file) : undefined),
      storage: ADMIN_STORAGE_PATH,
      attach: attach.admin,
    },
    adminAlone: {
      pages: file => (file.startsWith(ADMIN) || !isPage(file) ? pages(file) : undefined),
      storage: ADMIN_STORAGE_PATH,
      attach: attach.admin,
    },
  };
}

/* The address the browser is opened on: the sign-in page, with the start code after the #, which a browser sends to
   nobody. */
export const firstAddress = (url: string, startCode: string): string => `${url}login/#code=${startCode}`;
/* and while the program is not set up: the set-up, with the start code the same way */
export const setUpAddress = (admin: string, startCode: string): string => `${admin}#code=${startCode}`;

/* how a system opens an address in the person's browser: a program and its arguments, with no shell in between */
export function opener(platform: string, address: string): { command: string; args: string[] } {
  if (platform === 'win32') {
    return { command: 'rundll32', args: ['url.dll,FileProtocolHandler', address] };
  }
  if (platform === 'darwin') {
    return { command: 'open', args: [address] };
  }
  return { command: 'xdg-open', args: [address] };
}

export interface Started extends Listening {
  startCode: string;
  /* the address of the administration portal, ending in / */
  admin: string;
}

/* Starts the program with the arguments it was given. says writes a line of its output; folders and open are given by
   a test that keeps its files to itself and opens no browser. */
export async function start(
  given: readonly string[],
  pages: (path: string) => Page | undefined,
  says: (text: string) => void,
  with_: {
    folders?: Folders;
    open?: (address: string) => void;
    env?: Record<string, string | undefined>;
    /* the sets the program comes with, where it loads versions of tools from the places they are found in
       (tool-loading.ts) */
    tools?: { tools: GivenTools; statements: Statements; own?: string; from?: string };
  } = {},
): Promise<Started | null> {
  const parsed = parse(given);
  if ('error' in parsed) {
    says(parsed.error + '\n' + USAGE + '\n');
    return null;
  }
  const folder = resolve(parsed.folder || '.');
  if (!(await stat(folder).catch(() => null))?.isDirectory()) {
    says(`${folder} is not a folder on this computer.\n`);
    return null;
  }
  /* the project it is started on; a root folder that was named and holds none is said, and the projects are listed */
  const on = await startedOn(folder, parsed.root);
  if (on && 'said' in on) {
    says(on.said + '\n');
  }
  const started = on && !('said' in on) ? on : undefined;
  /* how it is deployed, from the environment: on this computer alone unless it says otherwise */
  const deployment = deploymentOf(with_.env ?? process.env);
  if ('error' in deployment) {
    says(deployment.error + '\n');
    return null;
  }
  /* what ide-io offers the tools of this program: files and the network always, the commands they declare as the
     deployment says (etalii.adp spec 116, FR-006) */
  offerIo({ processes: deployment.toolProcesses, network: true });
  offerToolCalls(
    {
      processes: deployment.toolProcesses,
      network: true,
      /* on a person's own computer where it listens on the loopback alone and is opened at no address of its own */
      ownComputer: deployment.address === LOOPBACK && !deployment.publicUrl,
      online: false,
    },
    /* ide-io's faces for the tool that declares what it reaches (etalii.adp spec 119) */
    (tool, configured) => ({
      home: homedir(),
      files,
      run: processesOf(tool).run,
      start: processesOf(tool).start,
      locate: processesOf(tool).locate,
      ask: networkOf(tool, configured).ask,
      connect: loopbackOf(tool).connect,
      ...callsOf(tool),
    }),
  );
  /* the work the tools do beside the service, each in a thread of its own (etalii.adp spec 124) */
  offerToolWorkers(threads(pages));
  const startCode = new StartCode();
  const folders = with_.folders ?? {
    ...foldersOf({ platform: process.platform, home: homedir(), env: process.env }),
    ...deployment.folders,
  };
  const clock = { now: () => Date.now(), wait: (ms: number) => new Promise<void>(done => setTimeout(done, ms)) };
  /* the git it runs: the one the administrator set, else the one it finds; what is wrong with it is said below */
  await knowVersionsIn(folders.settings);
  const git = await useGitPath(await readGitPath(folders.settings), true);
  /* Aikido takes every call named open for one that opens a file. This one makes the set-up of the system's own folders,
     and what it reads there goes through src/core/files.ts.
     nosemgrep: AIK_ts_generic_path_traversal */
  const setUp = await SetUp.open(folders, clock, newShortGuid);
  const workspace = await makeWorkspace({
    started,
    folders,
    name: hostname(),
    startCode,
    clock,
    says,
    open: () => setUp.ready,
    data: () => setUp.data,
    collaborate: deployment.collaborate,
    /* the shared view of a collaboration: the program's own where others reach it, else the published page (R11) */
    sharedView: deployment.publicUrl ? `${deployment.publicUrl}collaborate/` : PUBLISHED_SHARED_VIEW,
  });
  /* the versions of tools each project runs, where the program is given its sets to load others in place of */
  if (with_.tools) {
    const tools = new ProjectTools(
      { folders, ...with_.tools },
      projectId => workspace.toolsChanged?.(projectId),
      /* a tool that was added or taken away while the program runs: the catalogue is read anew */
      () => {
        workspace.catalogue = realCatalogue();
      },
    );
    workspace.tools = tools;
    workspace.server.within = (projectId, run) => tools.within(projectId, run);
    /* the tools Plicea does not come with that the places have are added before anything reads the catalogue */
    await tools.start();
    workspace.catalogue = realCatalogue();
  }
  /* what the computer had before the set-up is taken into the data folder when it is made, and what the users' files
     say is the accounts' from the start */
  setUp.fill = data => present(workspace.users, 'workspace.users').takeIn(data);
  await present(workspace.users, 'workspace.users').sync();
  let listening!: Listening;
  let adminListening: Listening | undefined;
  /* the address people open: the one a proxy in front of it is reached at, or the one it listens on */
  const shown = (): string => deployment.publicUrl ?? listening.url;
  const admin = makeAdmin({
    setUp,
    folders,
    name: hostname(),
    startCode,
    clock,
    userPortal: () => shown(),
    users: () => workspace,
    onReady: () => {
      says(`The administration portal is set up. The user portal is open at ${shown()}\n`);
    },
    says,
  });
  /* the files of the versions of tools the program loaded, which a page of a project that runs one loads */
  const served = (path: string): Page | undefined => {
    if (!path.startsWith('plicea-tools/')) {
      return pages(path);
    }
    const body = workspace.tools?.fileOf(path);
    const type = path.endsWith('.css')
      ? 'text/css; charset=utf-8'
      : path.endsWith('.json')
        ? 'application/json; charset=utf-8'
        : 'text/javascript; charset=utf-8';
    return body && { type, body };
  };
  const portals = portalsOf(served, () => setUp.ready, {
    user: socket => {
      attach(workspace, socket);
    },
    admin: socket => {
      attachAdmin(admin, socket);
    },
  });
  try {
    /* the two portals are of two origins unless asked otherwise: a script of a page of the user portal can then read
       nothing of the administrator's sign-in, nor call the administration portal as the administrator (the second
       architecture review, recommendation 2) */
    listening = await listen({
      port: parsed.port,
      portals: parsed.adminOnUserPort ? [portals.user, portals.admin] : [portals.user],
      deployment,
    });
    if (!parsed.adminOnUserPort) {
      adminListening = await listen({
        port: parsed.adminPort,
        from: listening.port + 1,
        portals: [portals.adminAlone],
        deployment,
      });
    }
  } catch (error) {
    says((error instanceof Error ? error.message : String(error)) + '\n');
    /* the port of the administration portal was not to be had: the user portal, which listens by then, is let go */
    await (listening as Listening | undefined)?.close();
    return null;
  }
  const adminUrl = (adminListening?.url ?? shown()) + ADMIN;
  if (reachable(deployment)) {
    says(
      `It listens on ${deployment.address}, where other computers reach it: who signs in is still asked for the start code it says, so a proxy in front of it is what keeps others out.\n`,
    );
  }
  const project =
    started && [started.repository, started.root, await refOf(started.repository)].filter(Boolean).join(' · ');
  /* where git cannot be run it is said before the banner, which ends with how the program is stopped */
  if (git.problem) {
    says(gitWarning(git.problem));
  }
  says(
    setUp.ready
      ? banner(shown(), startCode.text, project, adminUrl)
      : setUpBanner(adminUrl, startCode.text, project, shown()),
  );
  if (parsed.open) {
    const address = setUp.ready ? firstAddress(shown(), startCode.text) : setUpAddress(adminUrl, startCode.text);
    if (with_.open) {
      /* Aikido takes every call named open for one that opens a file. This one shows the program's own address in the
         browser.
         nosemgrep: AIK_ts_generic_path_traversal */
      with_.open(address);
    } else {
      const { command, args } = opener(process.platform, address);
      /* a computer without a browser to open says so, and the address above is opened by hand */
      /* Aikido warns of a command that is put together for a shell. There is no shell here: opener() names one fixed
         program for each system, and the address is the program's own and is handed over as one argument.
         nosemgrep: AIK_js_shell_injection_child_process */
      spawn(command, args, { stdio: 'ignore', detached: true })
        .on('error', () => {
          says('The browser could not be opened. Open the address above yourself.\n');
        })
        .unref();
    }
  }
  return {
    ...listening,
    startCode: startCode.text,
    admin: adminUrl,
    /* stopping lets go of the folders that are watched, too */
    close: async () => {
      workspace.opened.close();
      admin.close();
      await Promise.all([listening.close(), adminListening?.close()]);
    },
  };
}
