/* What the Debugger setting of the .NET tools comes to on this computer, and what is done where it comes to nothing
   (Peter, 2026-12-24: "a download + install option in the tool settings panel, just like how intellij works with
   git"): netcoredbg (https://github.com/Samsung/netcoredbg, MIT) is downloaded from its latest release for this system
   and unpacked into a folder of the program's own data, and the setting takes the path of what was unpacked. Nothing
   is installed for the whole computer, and nothing is changed on the PATH.

   It is downloaded with curl and unpacked with tar, which Windows (10 and later), macOS and Linux come with: the tar
   of Windows and of macOS reads a .zip as well. */
import { programNamed } from '../../../../core/platform/programs';
import { ToolFetchable, type ToolFound, type ToolFoundHost } from '../../../../core/platform/service/tool-call';
import type { ToolCallIo, ToolDeclaring } from '../../../../core/platform/service/tool-service';
import { nonEmpty } from '../../../../core/platform/present';

/** Where netcoredbg's releases are, for a person who gets it themselves. */
export const DEBUGGER_RELEASES = 'https://github.com/Samsung/netcoredbg/releases';
const LATEST = `${DEBUGGER_RELEASES}/latest/download/`;
/* how long a download, and the unpacking of it, may take */
const FETCH_MS = 10 * 60_000;

/** The file of a release that holds netcoredbg for a system, as Node.js names the system and its processor; undefined
    for one no release is made for, as a Mac with Apple's processor. */
export function debuggerAsset(platform: string, arch: string): string | undefined {
  switch (`${platform} ${arch}`) {
    case 'win32 x64':
      return 'netcoredbg-win64.zip';
    case 'linux x64':
      return 'netcoredbg-linux-amd64.tar.gz';
    case 'linux arm64':
      return 'netcoredbg-linux-arm64.tar.gz';
    case 'darwin x64':
      return 'netcoredbg-osx-amd64.tar.gz';
    default:
      return undefined;
  }
}

/** The version netcoredbg says it is, of what `netcoredbg --version` writes: "NET Core debugger 3.1.2-1054 (…)". */
export const debuggerVersion = (written: string): string =>
  /debugger\s+(\S+)/i.exec(written.split(/\r?\n/)[0] ?? '')?.[1] ?? '';

const said = (ran: { code: number; out: string; err: string }): string =>
  nonEmpty((ran.err || ran.out).trim().split(/\r?\n/).pop()) ?? `it ended with exit code ${ran.code}`;

/* downloads the release's file into the folder and unpacks it there; answers the program that was unpacked */
async function fetched(io: ToolCallIo, folder: string, asset: string): Promise<string> {
  const within = { root: folder, cwd: folder, timeoutMs: FETCH_MS };
  const got = await io.run(
    'curl',
    ['--fail', '--silent', '--show-error', '--location', '--output', asset, LATEST + asset],
    within,
  );
  if (got.code !== 0) {
    throw new Error(
      got.err.includes('ENOENT')
        ? `netcoredbg could not be downloaded: this computer has no curl. Download ${asset} from ${DEBUGGER_RELEASES}, unpack it, and name its folder here.`
        : `netcoredbg could not be downloaded: ${said(got)}`,
    );
  }
  const unpacked = await io.run('tar', ['-xf', asset], within);
  if (unpacked.code !== 0) {
    throw new Error(`${asset} was downloaded to ${folder} and could not be unpacked: ${said(unpacked)}`);
  }
  const separator = folder.includes('\\') ? '\\' : '/';
  const program = [folder, 'netcoredbg', asset.endsWith('.zip') ? 'netcoredbg.exe' : 'netcoredbg'].join(separator);
  if (!(await io.files.readFrom(program, 0, 1).catch(() => new Uint8Array())).length) {
    throw new Error(`${asset} was unpacked in ${folder}, and holds no netcoredbg.`);
  }
  return program;
}

/* why there is no debugger, as an error that offers the download where this system has one */
function missing(why: string, io: ToolCallIo, { offered, system }: ToolFoundHost): Error {
  const asset = system && offered.network ? debuggerAsset(system.platform, system.arch) : undefined;
  if (!system || !asset) {
    return new Error(`${why} Download it from ${DEBUGGER_RELEASES}, and name its program or its folder here.`);
  }
  return new ToolFetchable(`${why} It can be downloaded and installed for Plicea alone.`, {
    label: 'Download and install',
    run: () => fetched(io, system.programs, asset),
  });
}

/** What the Debugger setting of a .NET tool comes to: the netcoredbg it names, or the one on the PATH, with its
    version; where there is none, the offer to download and install it. */
export const debuggerFound =
  (tool: ToolDeclaring): ToolFound =>
  async host => {
    const { setting, offered, root } = host;
    if (!offered.processes || !root) {
      return '';
    }
    const io = host.io(tool);
    let command: string;
    let path: readonly string[];
    try {
      ({ command, path } = await programNamed(io, await setting('debugger'), 'netcoredbg'));
    } catch (error) {
      throw missing(error instanceof Error ? error.message : String(error), io, host);
    }
    const at = command === 'netcoredbg' ? await io.locate('netcoredbg') : command;
    if (!at) {
      throw missing('netcoredbg is not on the PATH.', io, host);
    }
    const ran = await io.run(command, ['--version'], { root, path });
    const version = debuggerVersion(ran.out);
    if (ran.code !== 0 || !version) {
      throw missing(`${at} does not say it is netcoredbg: ${said(ran)}.`, io, host);
    }
    return `netcoredbg ${version}, ${at}`;
  };
