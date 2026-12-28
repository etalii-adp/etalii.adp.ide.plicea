/* The arguments of the program, and what it says when it starts. */
import { VERSION } from '../core/service/version';
import { nth } from '../core/platform/present';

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
    const argument = nth(given, i);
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

/* where the pages of the administration portal are, and the page a portal that is not set up answers with */
export const ADMIN = 'admin/';
