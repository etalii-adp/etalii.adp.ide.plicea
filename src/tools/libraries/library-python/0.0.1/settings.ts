/* What the Python tools run with, as the settings of the Python library say it (Settings > Tools, Python): the Python
   program, whether a project runs in a virtual environment of its own, what installs into that, and the environment
   variables of what is installed, tested and run. The program and the variables are the person's or the host
   instance's alone (toolOwn), so that a project's files never say what runs on the computer that opens it; the other
   two, which only choose among what is written here, are set at any level. */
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
  environment: 'environment',
  installer: 'installer',
  variables: 'variables',
} as const;
/** Where a project runs: in the .venv of the project, made where there is none, or in the Python program as it is. */
export const ENVIRONMENTS = ['project', 'program'] as const;
export type Environment = (typeof ENVIRONMENTS)[number];
export const environmentIn = (said: unknown): Environment => ENVIRONMENTS.find(one => one === said) ?? 'project';
/** What installs into a .venv: uv, pip, or uv where it is there. */
export const INSTALLERS = ['found', 'uv', 'pip'] as const;
export type Installer = (typeof INSTALLERS)[number];
export const installerIn = (said: unknown): Installer => INSTALLERS.find(one => one === said) ?? 'found';

/** Python as the settings say it, with what a command of it runs in. */
export interface Settled {
  readonly io: ToolCallIo;
  /* the Python program: the one the settings name, or the first there is on the PATH; none where there is none */
  readonly command: string | undefined;
  /* whether the settings name it */
  readonly named: boolean;
  readonly within: Pick<ToolRunIn, 'env' | 'path'>;
  readonly environment: Environment;
  readonly installer: Installer;
}

type Reads = (key: string) => Promise<string | boolean | undefined>;
/** Whether a path is one of Windows, whose disks are named by a letter. */
export const isOfWindows = (path: string): boolean => /^[a-z]:/i.test(path) || path.includes('\\');
/* what Python writes is told as it is written, and read as the text it is, on every system */
const TOLD = { PYTHONUNBUFFERED: '1', PYTHONUTF8: '1' } as const;

/* the Python a path names, which may be the program or the folder it is in, under either of its names */
async function programAt(io: ToolCallIo, typed: string) {
  try {
    return await programNamed(io, typed, 'python');
  } catch (error) {
    return programNamed(io, typed, 'python3').catch(() => {
      throw error;
    });
  }
}
/** Python as the settings say it. */
export async function settledIn(io: ToolCallIo, setting: Reads): Promise<Settled> {
  const typed = String((await setting(SETTING.program)) ?? '').trim();
  const program = typed ? await programAt(io, typed) : { command: await onPath(io), path: [] };
  return {
    io,
    command: program.command,
    named: !!typed,
    within: { path: program.path, env: { ...TOLD, ...variablesIn(await setting(SETTING.variables)) } },
    environment: environmentIn(await setting(SETTING.environment)),
    installer: installerIn(await setting(SETTING.installer)),
  };
}
/* Python on the PATH: python3 before python, which may be an older one; on Windows its launcher py before both, since the
   python of a Windows without Python only opens the Store */
async function onPath(io: ToolCallIo): Promise<string | undefined> {
  for (const name of isOfWindows(io.home) ? ['py', 'python', 'python3'] : ['python3', 'python']) {
    if (await io.locate(name)) {
      return name;
    }
  }
  return undefined;
}
/** Python as a tool runs it for the person who asks. */
export const settledFor = (host: ToolServiceHost, tool: ToolDeclaring): Promise<Settled> =>
  settledIn(host.io(tool), key => host.settingOf(named.name, key));

/** What the settings come to on this computer: the version of Python, and where the program is. */
export const found: Readonly<Record<string, ToolFound>> = {
  [SETTING.program]: async ({ setting, offered, root, io }) => {
    if (!offered.processes || !root) {
      return '';
    }
    const { command, within, io: reached } = await settledIn(io(declared), setting);
    if (!command) {
      throw new Error('Python is not on the PATH: install Python, or name where it is here.');
    }
    const ran = await reached.run(
      command,
      ['-c', "import platform, sys; print(platform.python_version() + ', ' + sys.executable)"],
      { root, ...within },
    );
    const said = ran.out.trim();
    if (ran.code !== 0 || !said) {
      throw new Error(
        `Python does not say its version: ${nonEmpty((nonEmpty(ran.err) ?? ran.out).trim().split(/\r?\n/)[0]) ?? `it ended with exit code ${ran.code}`}`,
      );
    }
    return `Python ${said}`;
  },
};
