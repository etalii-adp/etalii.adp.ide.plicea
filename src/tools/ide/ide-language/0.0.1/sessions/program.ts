/* Where the program of a language service is on the computer Plicea runs on (etalii.adp spec 126, FR-022 to FR-026):
   the one a setting of its tool names, else the one on the PATH, with the version it says. Where there is none, the
   Settings dialog offers to download and install the one its tool states (install.ts). A language tool says the
   program once (ProgramSaid) and hands on what is made of it here: how a session finds it, and what the setting comes
   to. */
import { programNamed, type ProgramNamed } from '../../../../../core/platform/programs';
import type { ToolDeclaring } from '../../../../../core/platform/service/tool-service';
import type { ToolFound } from '../../../../../core/platform/service/tool-call';
import { installOffer, type Installable } from './install';
import type { LanguageFinding } from '../served';
import { nonEmpty } from '../../../../../core/platform/present';

/** The program of a language service, as its tool says it. */
export interface ProgramSaid {
  /* the tool that declares the command, and the hosts it is downloaded from, in its io */
  readonly tool: ToolDeclaring;
  /* what the program is called on the PATH, and by a person */
  readonly command: string;
  /* the key of the tool's setting that names it */
  readonly setting: string;
  /* what it is asked for its version with, and the version in what it writes then; '' where that is none. A program
     that says its version to no question has it in a file beside it (`beside`), which is read instead */
  readonly version:
    | { readonly arguments: readonly string[]; read: (written: string) => string }
    | { readonly beside: string; read: (written: string) => string };
  readonly installable?: Installable;
}

/** Finds the program for a session; refused in a sentence where it is not on this computer. */
export const programFound =
  (said: ProgramSaid) =>
  async (host: LanguageFinding): Promise<ProgramNamed> => {
    const io = host.io(said.tool);
    const found = await programNamed(io, await host.setting(said.setting), said.command);
    if (found.command === said.command && !(await io.locate(said.command))) {
      throw new Error(
        `${said.command} is not on this computer: Settings > Tools has the way to install it, in the row of its tool.`,
      );
    }
    return found;
  };

const lastLine = (ran: { code: number; out: string; err: string }): string =>
  nonEmpty((ran.err || ran.out).trim().split(/\r?\n/).pop()) ?? `it ended with exit code ${ran.code}`;

/** What the setting of the program comes to: the program it names, or the one on the PATH, with its version; where
    there is none, the offer to download and install it where its tool states one. */
export const languageFound =
  (said: ProgramSaid): ToolFound =>
  async host => {
    const { offered, root } = host;
    if (!offered.processes || !root) {
      return '';
    }
    const io = host.io(said.tool);
    const missing = (why: string): Error =>
      said.installable ? installOffer(why, said.installable, said.tool, host) : new Error(why);
    let found: ProgramNamed;
    try {
      found = await programNamed(io, await host.setting(said.setting), said.command);
    } catch (error) {
      throw missing(error instanceof Error ? error.message : String(error));
    }
    const at = found.command === said.command ? await io.locate(said.command) : found.command;
    if (!at) {
      throw missing(`${said.command} is not on the PATH.`);
    }
    const { version: asks } = said;
    if ('beside' in asks) {
      const separator = at.includes('\\') ? '\\' : '/';
      const file = at.slice(0, at.lastIndexOf(separator) + 1) + asks.beside;
      const written = await io.files.readFrom(file, 0, 10_000).then(
        bytes => new TextDecoder().decode(bytes),
        () => '',
      );
      const version = asks.read(written);
      if (!version) {
        throw missing(`${at} does not say it is ${said.command}: there is no ${asks.beside} beside it.`);
      }
      return `${said.command} ${version}, ${at}`;
    }
    const ran = await io.run(found.command, asks.arguments, { root, path: found.path, timeoutMs: 20_000 });
    const version = asks.read(`${ran.out}\n${ran.err}`);
    if (ran.code !== 0 || !version) {
      throw missing(`${at} does not say it is ${said.command}: ${lastLine(ran)}.`);
    }
    return `${said.command} ${version}, ${at}`;
  };
