/* What the .NET tools run with, as the settings of the .NET library say it (Settings > Tools, .NET; Peter, 2026-12-22): the
   dotnet program, the build type where none is chosen, and the environment variables of what is built and run. The
   program and the variables are the person's or the host instance's alone (toolOwn), so that a project's files never
   say what runs on the computer that opens it; the build type is set at any level. */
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

export const SETTING = { program: 'program', configuration: 'configuration', variables: 'variables' } as const;

/** The dotnet CLI as the settings say it, with what a command of it runs in. */
export interface Sdk {
  readonly io: ToolCallIo;
  readonly command: string;
  readonly within: Pick<ToolRunIn, 'env' | 'path'>;
}
type Reads = (key: string) => Promise<string | boolean | undefined>;
async function sdkIn(io: ToolCallIo, setting: Reads): Promise<Sdk> {
  const { command, path } = await programNamed(io, await setting(SETTING.program), 'dotnet');
  return { io, command, within: { path, env: variablesIn(await setting(SETTING.variables)) } };
}
/** The dotnet CLI a tool runs for the person who asks. */
export const sdkOf = (host: ToolServiceHost, tool: ToolDeclaring): Promise<Sdk> =>
  sdkIn(host.io(tool), key => host.settingOf(named.name, key));

/** The build type a call builds in: the one it is given, else the settings', else Debug. */
export async function configurationOf(host: ToolServiceHost, given: string | undefined): Promise<string> {
  const said = given ?? (await host.settingOf(named.name, SETTING.configuration));
  return typeof said === 'string' && said ? said : 'Debug';
}

/** What the settings come to on this computer: the SDK dotnet starts in the folder of the project, where a global.json
    may choose its version. */
export const found: Readonly<Record<string, ToolFound>> = {
  [SETTING.program]: async ({ setting, offered, root, io }) => {
    if (!offered.processes || !root) {
      return '';
    }
    const sdk = await sdkIn(io(declared), setting);
    const ran = await sdk.io.run(sdk.command, ['--version'], { root, ...sdk.within });
    const version = ran.out.trim();
    if (ran.code !== 0 || !version) {
      throw new Error(
        sdk.command === 'dotnet' && !(await sdk.io.locate('dotnet'))
          ? 'dotnet is not on the PATH: install the .NET SDK, or name where it is here.'
          : `dotnet does not say its version: ${nonEmpty((nonEmpty(ran.err) ?? ran.out).trim().split(/\r?\n/)[0]) ?? `it ended with exit code ${ran.code}`}`,
      );
    }
    const at = sdk.command === 'dotnet' ? await sdk.io.locate('dotnet') : sdk.command;
    return `.NET SDK ${version}${at ? `, ${at}` : ''}`;
  },
};
