/* What the Rust tools run with, as the settings of the Rust library say it (Settings > Tools, Rust; Peter, 2026-12-22): the
   cargo program, the toolchain of rustup, the profile where none is chosen, and the environment variables of what is
   built and run. The program and the variables are the person's or the host instance's alone (toolOwn), so that a
   project's files never say what runs on the computer that opens it; the toolchain, by its name alone, and the profile
   are set at any level. */
import { programNamed, variablesIn } from '../../../../core/platform/programs';
import type {
  ToolCallIo,
  ToolDeclaring,
  ToolRunIn,
  ToolServiceHost,
} from '../../../../core/platform/service/tool-service';
import type { ToolFound } from '../../../../core/platform/service/tool-call';
import { named, tool as declared } from './tool';
import { nonEmpty } from '../../../../core/platform/present';

export const SETTING = {
  program: 'program',
  toolchain: 'toolchain',
  profile: 'profile',
  variables: 'variables',
} as const;
/** The profiles a build is made in. */
export const PROFILES = ['debug', 'release'] as const;
export type Profile = (typeof PROFILES)[number];
export const profileIn = (said: unknown): Profile => PROFILES.find(one => one === said) ?? 'debug';

/** cargo as the settings say it, with what a command of it runs in. */
export interface Cargo {
  readonly io: ToolCallIo;
  readonly command: string;
  readonly within: Pick<ToolRunIn, 'env' | 'path'>;
}
type Reads = (key: string) => Promise<string | boolean | undefined>;
/* a name of a toolchain, as stable, nightly-2026-12-01 or 1.92.0-x86_64-pc-windows-msvc: never a path, which rustup would
   take as a folder of programs to run */
const TOOLCHAIN = /^[A-Za-z0-9][\w.-]*$/;
async function cargoIn(io: ToolCallIo, setting: Reads): Promise<Cargo> {
  const { command, path } = await programNamed(io, await setting(SETTING.program), 'cargo');
  const toolchain = String((await setting(SETTING.toolchain)) ?? '').trim();
  if (toolchain && !TOOLCHAIN.test(toolchain)) {
    throw new Error(
      `${toolchain} is no name of a Rust toolchain, as stable, nightly or 1.92.0 (Settings > Tools > Rust).`,
    );
  }
  return {
    io,
    command,
    within: {
      path,
      env: {
        ...variablesIn(await setting(SETTING.variables)),
        ...(toolchain ? { RUSTUP_TOOLCHAIN: toolchain } : {}),
      },
    },
  };
}
/** The cargo a tool runs for the person who asks. */
export const cargoOf = (host: ToolServiceHost, tool: ToolDeclaring): Promise<Cargo> =>
  cargoIn(host.io(tool), key => host.settingOf(named.name, key));

/** The profile a call builds in: the one it is given, else the settings', else debug. */
export const profileFor = async (host: ToolServiceHost, given: Profile | undefined): Promise<Profile> =>
  given ?? profileIn(await host.settingOf(named.name, SETTING.profile));

/** What the settings come to on this computer: the cargo of the toolchain that holds in the folder of the project, where
    a rust-toolchain.toml may choose it. */
export const found: Readonly<Record<string, ToolFound>> = {
  [SETTING.program]: async ({ setting, offered, root, io }) => {
    if (!offered.processes || !root) {
      return '';
    }
    const cargo = await cargoIn(io(declared), setting);
    const ran = await cargo.io.run(cargo.command, ['--version'], { root, ...cargo.within });
    const version = ran.out.trim();
    if (ran.code !== 0 || !version) {
      throw new Error(
        cargo.command === 'cargo' && !(await cargo.io.locate('cargo'))
          ? 'cargo is not on the PATH: install Rust, or name where it is here.'
          : `cargo does not say its version: ${nonEmpty((nonEmpty(ran.err) ?? ran.out).trim().split(/\r?\n/)[0]) ?? `it ended with exit code ${ran.code}`}`,
      );
    }
    const at = cargo.command === 'cargo' ? await cargo.io.locate('cargo') : cargo.command;
    return `${version}${at ? `, ${at}` : ''}`;
  },
};
