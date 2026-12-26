/* What the analysis runs with, as its settings say it (Settings > Tools, .NET Sonar analysis): the SonarQube server and
   the token it is asked with, where the SonarScanner for .NET is, and what an analysis takes in. The server, the token
   and the scanner are the person's or the host instance's alone (toolOwn), so that a project's files never say what runs
   on the computer that opens it, or where its code is sent. */
import { programNamed } from '../../../../core/platform/programs';
import type { ToolCallIo } from '../../../../core/platform/service/tool-service';
import type { ToolFound } from '../../../../core/platform/service/tool-call';
import { tool as declared } from './tool';

export const SETTING = {
  server: 'server',
  token: 'token',
  scanner: 'scanner',
  tests: 'tests',
  coverage: 'coverage',
  exclusions: 'exclusions',
  problems: 'problems',
} as const;
export const DEFAULT_SERVER = 'http://localhost:9000';
export const SCANNER = 'dotnet-sonarscanner';

/** The address of the server as the setting says it, without a / at its end; refused in words where it is none. */
export function serverNamed(said: unknown): string {
  const typed = typeof said === 'string' ? said.trim() : '';
  if (!typed) {
    return DEFAULT_SERVER;
  }
  let url: URL;
  try {
    url = new URL(/^[a-z]+:\/\//i.test(typed) ? typed : `http://${typed}`);
  } catch {
    throw new Error(`${typed} is no address of a server, as ${DEFAULT_SERVER}.`);
  }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.username || url.password) {
    throw new Error('The address of the server holds a name or a password: set a token instead.');
  }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) {
    throw new Error(
      `${url.origin} is reached over http, which only a server on this computer is: name one elsewhere by https.`,
    );
  }
  return `${url.origin}${url.pathname}`.replace(/(?<!\/)\/+$/, '');
}

/** What the server says of itself: whether it is up, and its version. */
export async function serverSaid(io: ToolCallIo, address: string): Promise<string> {
  let answer: Response;
  try {
    answer = await io.ask(`${address}/api/system/status`, { signal: AbortSignal.timeout(8000) });
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    throw new Error(/fetch failed|abort|timeout/i.test(why) ? `No SonarQube answers at ${address}.` : why, {
      cause: error,
    });
  }
  const said = (await answer.json().catch(() => ({}))) as { status?: string; version?: string };
  if (!said.version) {
    throw new Error(`What answers at ${address} is no SonarQube.`);
  }
  if (said.status !== 'UP') {
    throw new Error(
      `SonarQube at ${address} is ${(said.status ?? 'not up').toLowerCase()}: wait until it has started.`,
    );
  }
  return `SonarQube ${said.version}`;
}

/** The SonarScanner for .NET: the one the setting names, else the one on the PATH, else the one of dotnet tool install
    in the person's home folder, which a program that was started before it was installed has not on its PATH. */
export async function scannerOf(io: ToolCallIo, said: unknown): Promise<{ command: string; path: readonly string[] }> {
  if (typeof said === 'string' && said.trim() && said.trim() !== SCANNER) {
    return programNamed(io, said, SCANNER);
  }
  const found = await io.locate(SCANNER);
  if (found) {
    return { command: found, path: [] };
  }
  return programNamed(io, '~/.dotnet/tools', SCANNER).catch(() => {
    throw new Error('The SonarScanner for .NET is not installed.');
  });
}
/** Which scanner it is, as it says itself. */
export async function scannerSaid(
  io: ToolCallIo,
  scanner: { command: string; path: readonly string[] },
  root: string,
): Promise<string> {
  const ran = await io.run(scanner.command, [], { root, path: scanner.path, timeoutMs: 30_000 });
  const said = /SonarScanner for \.NET [\d.]+/.exec(`${ran.out}\n${ran.err}`)?.[0];
  if (!said) {
    throw new Error(`${scanner.command} does not say it is the SonarScanner for .NET.`);
  }
  return said;
}

/** What the settings come to on this computer, for the Settings dialog. */
export const found: Readonly<Record<string, ToolFound>> = {
  [SETTING.server]: async ({ setting, offered, io }) =>
    offered.processes ? serverSaid(io(declared), serverNamed(await setting(SETTING.server))) : '',
  [SETTING.scanner]: async ({ setting, offered, root, io }) => {
    if (!offered.processes || !root) {
      return '';
    }
    const reach = io(declared);
    const scanner = await scannerOf(reach, await setting(SETTING.scanner));
    return `${await scannerSaid(reach, scanner, root)}, ${scanner.command}`;
  },
};
