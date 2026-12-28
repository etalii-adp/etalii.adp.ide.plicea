/* What the Node.js tools run with, as the settings of the Node.js library say it (Settings > Tools, Node.js; Peter,
   2026-12-22): the node program, the package manager that installs, and the environment variables of what is installed,
   built and run. The program and the variables are the person's or the host instance's alone (toolOwn), so that a
   project's files never say what runs on the computer that opens it; the package manager is set at any level. */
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

export const SETTING = { program: 'program', manager: 'packageManager', variables: 'variables' } as const;
export const MANAGERS = ['npm', 'pnpm', 'yarn'] as const;
export type Manager = (typeof MANAGERS)[number];
export const managerOf = (said: unknown): Manager | undefined => MANAGERS.find(one => one === said);

/** Node.js as the settings say it, with what a command of it runs in, and the package manager they name, if any. */
export interface Node {
  readonly io: ToolCallIo;
  readonly command: string;
  readonly within: Pick<ToolRunIn, 'env' | 'path'>;
  readonly manager?: Manager;
}
type Reads = (key: string) => Promise<string | boolean | undefined>;
async function nodeIn(io: ToolCallIo, setting: Reads): Promise<Node> {
  const { command, path } = await programNamed(io, await setting(SETTING.program), 'node');
  const manager = managerOf(await setting(SETTING.manager));
  return {
    io,
    command,
    within: { path, env: variablesIn(await setting(SETTING.variables)) },
    ...(manager ? { manager } : {}),
  };
}
/** The Node.js a tool runs for the person who asks. */
export const nodeOf = (host: ToolServiceHost, tool: ToolDeclaring): Promise<Node> =>
  nodeIn(host.io(tool), key => host.settingOf(named.name, key));

/** What the settings come to on this computer: the version of Node.js, and where the program is. */
export const found: Readonly<Record<string, ToolFound>> = {
  [SETTING.program]: async ({ setting, offered, root, io }) => {
    if (!offered.processes || !root) {
      return '';
    }
    const node = await nodeIn(io(declared), setting);
    const ran = await node.io.run(node.command, ['-p', "process.version + ', ' + process.execPath"], {
      root,
      ...node.within,
    });
    const said = ran.out.trim();
    if (ran.code !== 0 || !said) {
      throw new Error(
        node.command === 'node' && !(await node.io.locate('node'))
          ? 'node is not on the PATH: install Node.js, or name where it is here.'
          : `node does not say its version: ${nonEmpty((nonEmpty(ran.err) ?? ran.out).trim().split(/\r?\n/)[0]) ?? `it ended with exit code ${ran.code}`}`,
      );
    }
    return `Node.js ${said}`;
  },
};
