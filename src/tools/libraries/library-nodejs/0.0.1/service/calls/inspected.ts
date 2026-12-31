/* Starts a script so that a debugger can attach to it. */
import { joined, folderOf, whereOf, decoded, installedToRun, missing } from './packages';
import type { ToolDeclaring, ToolServiceHost } from '../../../../../../core/platform/service/tool-service';
import type { DebugTelling, Debugger } from '../../../../../ide/ide-debug/0.0.1/public';
import { readPackageJson, packageNameOf } from '../../read-package-json';
import { nodeOf } from '../../settings';
import { NodeInspector } from '../../node-inspector';
import { chatterOf } from '../../inspector';

/* how long the program is given to wait for its debugger once it started */
const ATTACH_MS = 30_000;

/* the package.json a script is of: the item's own, or, for a solution, one of a package it names */
export const scriptFileOf = (file: string, solution: boolean, of: string | undefined): string =>
  solution && of ? joined(folderOf(file), of) : file;

/* Starts a script of a package with every process of Node.js it starts waiting for a debugger (--inspect-wait, at a
   port of the loopback each), attaches to each as it says where it listens, and answers once the first is attached or
   the script ended. What the script writes is told as the protocol's output, beside what the inspector says itself. */
export async function inspected(
  tool: ToolDeclaring,
  given: { readonly script: string; readonly package?: string },
  host: ToolServiceHost,
  telling: DebugTelling,
  solution: boolean,
): Promise<{ debugger: Debugger; program: string }> {
  const { root, file } = whereOf(host);
  const io = host.io(tool);
  const target = scriptFileOf(file, solution, given.package);
  const folder = folderOf(target);
  const read = readPackageJson(decoded(await io.files.read(target)));
  if (!read.scripts.some(one => one.name === given.script)) {
    throw new Error(`${packageNameOf(read, target)} has no script called ${given.script}.`);
  }
  const node = await nodeOf(host, tool);
  await installedToRun(host, node, root, folder);
  const inspector = new NodeInspector((address, told) => io.connect(address, told), telling.told);
  let first!: () => void;
  const attached = new Promise<void>(done => (first = done));
  let started: { stop: () => void };
  try {
    started = await io.start(
      node.command,
      ['--run', given.script],
      {
        root,
        cwd: folder,
        path: node.within.path,
        env: {
          ...node.within.env,
          NODE_OPTIONS: ['--inspect-wait=127.0.0.1:0', node.within.env?.NODE_OPTIONS].filter(Boolean).join(' '),
        },
      },
      {
        out: (line, err) => {
          const { chatter, address } = chatterOf(line);
          if (address) {
            inspector.attach(address).then(first, (error: unknown) => {
              telling.told('output', {
                category: 'stderr',
                output: `${error instanceof Error ? error.message : String(error)}\n`,
              });
              first();
            });
          }
          if (!chatter) {
            telling.told('output', { category: err ? 'stderr' : 'stdout', output: `${line}\n` });
          }
        },
        exit: code => {
          telling.told('exited', { exitCode: code });
          inspector.ended();
          telling.ended();
          first();
        },
      },
    );
  } catch (error) {
    throw missing(error);
  }
  const late = setTimeout(first, ATTACH_MS);
  await attached;
  clearTimeout(late);
  return {
    debugger: {
      ask: <T>(command: string, args?: object) => inspector.ask<T>(command, args as Record<string, unknown>),
      stop: () => {
        inspector.ended();
        started.stop();
      },
    },
    program: `node --run ${given.script} (${packageNameOf(read, target)})`,
  };
}
