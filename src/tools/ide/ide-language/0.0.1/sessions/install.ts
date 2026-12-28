/* What a tool lets a person download and install (etalii.adp spec 126, contracts/installable.md; Peter, 2026-12-24:
   "for each of the LSP service tools that depends on a third-party runtime that cannot be embedded: on the settings
   panel add a Download + Install button"): a program of a stated version, with for each system the https address of
   its publisher's file, its size and its SHA-256. Nothing is downloaded but on the person's press in the Settings
   dialog (ToolFetchable): the file is read from the address, held to the size and the SHA-256, unpacked here
   (unpack.ts), and its files are written into a folder of Plicea's own data, whole or not at all. Nothing is installed
   for the whole computer, and nothing is changed on the PATH. */
import { ToolFetchable, type ToolFetching, type ToolFoundHost } from '../../../../../core/platform/service/tool-call';
import type { ToolCallIo } from '../../../../../core/platform/service/tool-service';
import { unpacked, type Unpack } from './unpack';
import { ignored } from '../../../../../core/log';

/** A system a program is published for, as Node.js names the system and its processor. */
export type InstallSystem = `${'win32' | 'darwin' | 'linux'}-${'x64' | 'arm64'}`;

/** The file of a program for one system. */
export interface InstallFile {
  /* https, of a host the tool declares in its io */
  readonly address: string;
  /* its size where its publisher states it, which the download is held to; else the most it may be (`most`) */
  readonly bytes?: number;
  readonly most?: number;
  /* in hexadecimal: the SHA-256, or the SHA-512 where that is what its publisher states; both absent only where the
     publisher gives none, which the button's words say */
  readonly sha256?: string | undefined;
  readonly sha512?: string;
  readonly unpack: Unpack;
  /* the program's path inside what was unpacked, with forward slashes */
  readonly program: string;
  /* more files of it the system runs, by their paths inside what was unpacked: the programs the program starts itself,
     where the archive does not say that they run */
  readonly runs?: readonly string[];
}

/** A program a person can download and install for Plicea alone. */
export interface Installable {
  readonly name: string;
  readonly publisher: string;
  readonly version: string;
  readonly licence: string;
  /* where a person finds it to install it themselves */
  readonly from: string;
  readonly systems: Partial<Record<InstallSystem, InstallFile>>;
}

/** The size of a download, as a person reads it. */
export const sizeSaid = (bytes: number): string =>
  bytes >= 1024 * 1024 ? `${Math.round(bytes / (1024 * 1024))} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** The file of a program for a system; undefined where none is published for it. */
export const installFileOf = (
  installable: Installable,
  system: { platform: string; arch: string },
): InstallFile | undefined => installable.systems[`${system.platform}-${system.arch}` as InstallSystem];

/** The folder a program of a version is installed in, under the tool's programs. */
export const installFolder = (installable: Installable): string =>
  `${installable.name}-${installable.version}`.replace(/[^A-Za-z0-9._+-]/g, '-');

/* the most a download may be where its publisher states no size */
const MOST_UNSTATED = 512 * 1024 * 1024;

const hex = (bytes: ArrayBuffer): string =>
  [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, '0')).join('');

/* reads what an address answers, telling how far it is; refused where it answers no file, more than it should, or the
   person cancelled */
async function downloaded(io: ToolCallIo, file: InstallFile, told: ToolFetching): Promise<Uint8Array> {
  if (!file.address.startsWith('https://')) {
    throw new Error(`${file.address} is no https address.`);
  }
  const answered = await io.ask(file.address, { signal: told.signal, redirect: 'follow' });
  if (!answered.ok || !answered.body) {
    throw new Error(`${new URL(file.address).host} answered ${answered.status} for the download.`);
  }
  /* held to the size its publisher states, or to the most it may be where none is stated */
  const stated = file.bytes;
  const most = stated ?? file.most ?? MOST_UNSTATED;
  const length = Number(answered.headers.get('content-length'));
  const total = stated ?? (Number.isFinite(length) && length > 0 ? length : 0);
  const parts: Uint8Array[] = [];
  let done = 0;
  told.progress(0, total);
  const reader = answered.body.getReader();
  for (;;) {
    const { done: over, value } = await reader.read();
    if (over) {
      break;
    }
    if (done + value.length > most) {
      await reader.cancel().catch(ignored('ide-language/install'));
      throw new Error(
        stated === undefined
          ? `The download is larger than ${sizeSaid(most)}, the most it may be.`
          : 'The download is larger than its publisher said it is.',
      );
    }
    parts.push(value);
    done += value.length;
    told.progress(done, Math.max(total, done));
  }
  if (stated !== undefined && done !== stated) {
    throw new Error(`The download ended after ${done} of ${stated} bytes.`);
  }
  const held = new Uint8Array(done);
  let at = 0;
  for (const part of parts) {
    held.set(part, at);
    at += part.length;
  }
  return held;
}

/** Downloads a program for a system and installs it under the tool's programs; answers the whole path of the program.
    Refused with a sentence, and with nothing left behind, where anything of it fails. */
export async function installed(
  io: ToolCallIo,
  installable: Installable,
  file: InstallFile,
  programs: string,
  told: ToolFetching,
): Promise<string> {
  let bytes: Uint8Array;
  try {
    bytes = await downloaded(io, file, told);
  } catch (error) {
    if (told.signal.aborted) {
      throw new Error(`The download of ${installable.name} was cancelled.`, { cause: error });
    }
    throw new Error(
      `${installable.name} could not be downloaded: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
  for (const [name, expected] of [
    ['SHA-256', file.sha256],
    ['SHA-512', file.sha512],
  ] as const) {
    if (expected) {
      const sum = hex(await crypto.subtle.digest(name, bytes as Uint8Array<ArrayBuffer>));
      if (sum !== expected.toLowerCase()) {
        throw new Error(
          `The download of ${installable.name} is not the file its publisher made: its ${name} is ${sum}, and ${expected.toLowerCase()} was expected. Nothing was installed.`,
        );
      }
    }
  }
  const files = unpacked(bytes, file.unpack, file.program, file.runs);
  if (told.signal.aborted) {
    throw new Error(`The download of ${installable.name} was cancelled.`);
  }
  const folder = await told.put(installFolder(installable), files);
  const separator = programs.includes('\\') || folder.includes('\\') ? '\\' : '/';
  return [folder, ...file.program.split('/')].join(separator);
}

/** Why a program is not there, as an error that offers to download and install it where its publisher has a file for
    this system: the message names the program, its publisher, version, licence and size. */
export function installOffer(
  why: string,
  installable: Installable,
  tool: Parameters<ToolFoundHost['io']>[0],
  { offered, system, io }: ToolFoundHost,
): Error {
  const file = system ? installFileOf(installable, system) : undefined;
  if (!system || !file || !offered.network) {
    return new Error(
      `${why} ${installable.name} ${installable.version} by ${installable.publisher} is found at ${installable.from}: install it, and name its program or its folder here.`,
    );
  }
  return new ToolFetchable(
    `${why} Plicea can download ${installable.name} ${installable.version} by ${installable.publisher} (${installable.licence}${file.bytes === undefined ? '' : `, ${sizeSaid(file.bytes)}`}) from ${new URL(file.address).host} and install it for Plicea alone${file.sha256 || file.sha512 ? '' : '; its publisher gives no checksum to hold the download to'}.`,
    {
      label: 'Download and install',
      run: told => {
        if (!told) {
          return Promise.reject(
            new Error(`This Plicea cannot install ${installable.name}: update it, or install it yourself.`),
          );
        }
        return installed(io(tool), installable, file, system.programs, told);
      },
    },
  );
}
