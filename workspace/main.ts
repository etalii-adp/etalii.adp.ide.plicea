/* Starts the program: reads its arguments, listens, says in its own output where it is and what its start code is, and
   opens the browser there (contracts/workspace-service.md). A password, a sign-in and a file's content are never
   written to its output. */
import { spawn } from 'node:child_process';
import { stat } from 'node:fs/promises';
import { homedir, hostname } from 'node:os';
import { resolve } from 'node:path';
import { StartCode } from './accounts';
import { listen, type Listening, type Page } from './http';
import { refOf } from './project';
import { attach, makeWorkspace } from './service';
import { startedOn } from './stores/projects';
import { foldersOf, type Folders } from './system';

export interface Arguments {
  /* a folder in a clone: the project to open; the folder the program was started in where none is named */
  folder: string;
  /* the project's root folder, from the root of the repository */
  root: string;
  /* the port to listen on; 0 for the usual one, or the next that is free */
  port: number;
  /* whether the browser is opened */
  open: boolean;
}

export const USAGE = `Usage: node adp-workspace.mjs [folder] [--root <folder in the repository>] [--port <number>] [--no-open]`;

/* the arguments as they were given, or the words for what is wrong with them */
export function parse(given: readonly string[]): Arguments | { error: string } {
  const parsed: Arguments = { folder: '', root: '', port: 0, open: true };
  for (let i = 0; i < given.length; i++) {
    const argument = given[i];
    if (argument === '--no-open') parsed.open = false;
    else if (argument === '--root' || argument === '--port') {
      const value = given[++i];
      if (value === undefined || value.startsWith('--')) return { error: `${argument} needs a value.` };
      if (argument === '--root') parsed.root = value;
      else {
        const port = Number(value);
        if (!Number.isInteger(port) || port < 1 || port > 65535)
          return { error: `${value} is not a port. A port is a number from 1 to 65535.` };
        parsed.port = port;
      }
    } else if (argument.startsWith('--')) return { error: `${argument} is not an argument of the program.` };
    else if (parsed.folder) return { error: `One folder is opened, and ${parsed.folder} and ${argument} are two.` };
    else parsed.folder = argument;
  }
  return parsed;
}

/* what the program writes when it has started, and nothing more unless something fails; project is the project it
   was started on, by its repository, its root folder and what is checked out, and nothing where it lists them */
export const banner = (url: string, startCode: string, project = ''): string =>
  [
    'ADP workspace',
    `  Open        ${url}`,
    ...(project ? [`  Project     ${project}`] : []),
    `  Start code  ${startCode}   (asked for when an account is made or a password is set)`,
    '  Stop with Ctrl+C',
    '',
  ].join('\n');

/* The address the browser is opened on: the sign-in page, with the start code after the #, which a browser sends to
   nobody. */
export const firstAddress = (url: string, startCode: string): string => `${url}login/#code=${startCode}`;

/* how a system opens an address in the person's browser: a program and its arguments, with no shell in between */
export function opener(platform: string, address: string): { command: string; args: string[] } {
  if (platform === 'win32') return { command: 'rundll32', args: ['url.dll,FileProtocolHandler', address] };
  if (platform === 'darwin') return { command: 'open', args: [address] };
  return { command: 'xdg-open', args: [address] };
}

export interface Started extends Listening {
  startCode: string;
}

/* Starts the program with the arguments it was given. says writes a line of its output; folders and open are given by
   a test that keeps its files to itself and opens no browser. */
export async function start(
  given: readonly string[],
  pages: (path: string) => Page | undefined,
  says: (text: string) => void,
  with_: { folders?: Folders; open?: (address: string) => void } = {},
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
  if (on && 'said' in on) says(on.said + '\n');
  const started = on && !('said' in on) ? on : undefined;
  const startCode = new StartCode();
  const workspace = await makeWorkspace({
    started,
    folders: with_.folders ?? foldersOf({ platform: process.platform, home: homedir(), env: process.env }),
    name: hostname(),
    startCode,
    says,
  });
  let listening: Listening;
  try {
    listening = await listen({ port: parsed.port, pages, attach: socket => attach(workspace, socket) });
  } catch (error) {
    says((error instanceof Error ? error.message : String(error)) + '\n');
    return null;
  }
  says(
    banner(
      listening.url,
      startCode.text,
      started && [started.repository, started.root, await refOf(started.repository)].filter(Boolean).join(' · '),
    ),
  );
  if (parsed.open) {
    const address = firstAddress(listening.url, startCode.text);
    if (with_.open) with_.open(address);
    else {
      const { command, args } = opener(process.platform, address);
      /* a computer without a browser to open says so, and the address above is opened by hand */
      spawn(command, args, { stdio: 'ignore', detached: true })
        .on('error', () => says('The browser could not be opened. Open the address above yourself.\n'))
        .unref();
    }
  }
  return {
    ...listening,
    startCode: startCode.text,
    /* stopping lets go of the folders that are watched, too */
    close: async () => {
      workspace.opened.close();
      await listening.close();
    },
  };
}
