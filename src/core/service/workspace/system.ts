/* Where the program keeps what is in no repository: the folders the system has for that, on Windows, macOS and Linux
   (research R16). Data holds the accounts, the sign-ins that are kept and each account's list of projects; settings
   holds each account's settings that belong to no project. A file is written beside itself and renamed, so one that is
   read is whole, and only the user reads it where the system has such a right. */
import { chmod, mkdir, rm } from 'node:fs/promises';
import { dirname, join, win32, posix } from 'node:path';
import { readText, writeTo } from '../../files';
import { renameSoon } from './rename';

export interface Folders {
  data: string;
  settings: string;
}

/* what the system says of itself, as far as the folders follow from it */
export interface System {
  platform: string;
  home: string;
  env: Record<string, string | undefined>;
}

const VENDOR = 'EtAlii';
/* the folder keeps the name it had before the experiment was named Plicea: what a person set up is in it */
const PRODUCT = 'ADP';
const NAME = 'etalii-adp';

/* the folders of a system; a variable that is not set, or names no absolute path, is not followed */
export function foldersOf({ platform, home, env }: System): Folders {
  if (platform === 'win32') {
    const at = (name: string, ...below: string[]): string => {
      const set = env[name];
      return win32.join(set && win32.isAbsolute(set) ? set : win32.join(home, 'AppData', ...below), VENDOR, PRODUCT);
    };
    return { data: at('LOCALAPPDATA', 'Local'), settings: at('APPDATA', 'Roaming') };
  }
  if (platform === 'darwin') {
    return {
      data: posix.join(home, 'Library', 'Application Support', VENDOR, PRODUCT),
      settings: posix.join(home, 'Library', 'Preferences', VENDOR, PRODUCT),
    };
  }
  const at = (name: string, ...below: string[]): string => {
    const set = env[name];
    return posix.join(set && posix.isAbsolute(set) ? set : posix.join(home, ...below), NAME);
  };
  return { data: at('XDG_DATA_HOME', '.local', 'share'), settings: at('XDG_CONFIG_HOME', '.config') };
}

/* the text of a file that is kept, or nothing where there is none */
export async function readKept(file: string): Promise<string | null> {
  try {
    return await readText(file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return null;
    }
    throw error;
  }
}

let writes = 0;
/* Writes a file that is kept: to a file beside it that only the user reads, which then takes its place. Its folders
   are made for the user alone as well. */
export async function writeKept(file: string, text: string): Promise<void> {
  await mkdir(dirname(file), { recursive: true, mode: 0o700 });
  const beside = join(dirname(file), `.${process.pid}-${++writes}.tmp`);
  try {
    await writeTo(beside, text, { mode: 0o600, flag: 'wx' });
    /* a mask of the process can take rights away and never gives one, so the file is the user's alone either way; where
       a system knows no such rights this changes nothing */
    await chmod(beside, 0o600);
    await renameSoon(beside, file);
  } catch (error) {
    await rm(beside, { force: true });
    throw error;
  }
}
