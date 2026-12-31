/* Reads how a C# program is composed with Roslyn, the compiler of C#, which every .NET SDK brings: the reader is a small C#
   program (analyzer.ts) that the SDK of the person compiles against its own Roslyn, once for each version of that SDK,
   and that is run on the source each time. So nothing is downloaded, what is read is read by the compiler that builds
   the program, and nothing of the program itself is run. */
import type { ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import { sdkOf, type Sdk } from '../../../../libraries/library-dotnet/0.0.1/public';
import { tool } from '../tool';
import { ANALYZER } from './analyzer';
import { nonEmpty } from '../../../../../core/platform/present';

const COMPILING = 120_000;
const READING = 180_000;
/* a program that is run once and briefly starts sooner as a small one that is not compiled to the best of code at once */
const QUICKLY = { DOTNET_gcServer: '0', DOTNET_TieredCompilation: '1', DOTNET_TieredPGO: '0' };

/* the parts of .NET a list of the CLI names: "10.0.116 [/usr/lib/dotnet/sdk]" */
interface Part {
  readonly name: string;
  readonly version: string;
  readonly folder: string;
}
export const partsIn = (listed: string): Part[] =>
  listed.split(/\r?\n/).flatMap(line => {
    const [, name = '', version, folder] = /^(?:(\S+) )?(\d\S*) \[(.+)\]$/.exec(line.trim()) ?? [];
    return version && folder ? [{ name, version, folder }] : [];
  });
const NUMBERS = new Intl.Collator('en', { numeric: true });
/** The newest runtime of the generation of an SDK, else the newest there is. */
export function runtimeFor(sdk: string, parts: readonly Part[]): Part | undefined {
  const own = parts
    .filter(one => one.name === 'Microsoft.NETCore.App')
    .sort((a, b) => NUMBERS.compare(b.version, a.version));
  return own.find(one => one.version.split('.')[0] === sdk.split('.')[0]) ?? own.at(0);
}

/** The assemblies among the files of a runtime, which the reader is compiled against. On Windows the native libraries
    beside them end in .dll as well, as System.IO.Compression.Native.dll does, and the compiler refuses those. */
export const assembliesIn = (names: readonly string[]): string[] =>
  names.filter(
    one =>
      /^(System.*|netstandard|mscorlib|Microsoft\.CSharp|Microsoft\.Win32.*)\.dll$/i.test(one) &&
      !/\.Native\./i.test(one),
  );

/* what one of them is called: another reader, or another SDK, is another file */
function nameOf(version: string): string {
  let hash = 5381;
  for (let at = 0; at < ANALYZER.length; at++) {
    hash = (Math.imul(hash, 33) ^ ANALYZER.charCodeAt(at)) >>> 0;
  }
  return `dependencies-${hash.toString(16)}-${version.replace(/[^\w.-]/g, '_')}.dll`;
}
const join = (...parts: string[]): string => parts.join('/');

/* the readers that were compiled, or are being, since the program started: by where they are */
const made = new Map<string, Promise<void>>();

async function compiled(
  sdk: Sdk,
  within: {
    readonly root: string;
    readonly cwd: string;
    readonly env: Record<string, string>;
    readonly path?: readonly string[];
  },
  at: { readonly file: string; readonly folder: string; readonly compiler: string; readonly runtime: string },
): Promise<void> {
  const there = await sdk.io.files.list(at.folder).catch(() => []);
  if (there.some(one => join(at.folder, one.name) === at.file)) {
    return;
  }
  const assemblies = assembliesIn((await sdk.io.files.list(at.runtime)).map(one => one.name));
  const ran = await sdk.io.run(
    sdk.command,
    [
      join(at.compiler, 'csc.dll'),
      '-nologo',
      '-langversion:latest',
      '-nullable:enable',
      '-optimize+',
      `-out:${at.file}`,
      ...assemblies.map(one => `-r:${join(at.runtime, one)}`),
      `-r:${join(at.compiler, 'Microsoft.CodeAnalysis.dll')}`,
      `-r:${join(at.compiler, 'Microsoft.CodeAnalysis.CSharp.dll')}`,
      '-',
    ],
    { ...within, input: ANALYZER, timeoutMs: COMPILING },
  );
  if (ran.code !== 0) {
    throw new Error(`The reader of C# could not be made with this .NET SDK: ${firstOf(nonEmpty(ran.out) ?? ran.err)}`);
  }
}
const firstOf = (said: string): string => nonEmpty(said.trim().split(/\r?\n/)[0]) ?? 'it did not say why';

/** Reads the source of an item, and answers what the reader wrote of it. */
export async function readSource(
  host: ToolServiceHost,
  { root, file }: { readonly root: string; readonly file: string },
): Promise<unknown> {
  const sdk = await sdkOf(host, tool);
  const folder = await host.programs?.();
  if (folder === undefined) {
    throw new Error('This Plicea keeps no programs, so it cannot read C#');
  }
  /* in the folder of the source, where a global.json may choose the version of the SDK */
  const { env, path } = sdk.within;
  const within = { root, cwd: await folderOf(sdk, file), env: { ...env, ...QUICKLY }, ...(path ? { path } : {}) };
  const said = async (...args: string[]): Promise<string> => {
    const ran = await sdk.io.run(sdk.command, args, within);
    if (ran.code !== 0) {
      throw new Error(
        sdk.command === 'dotnet' && !(await sdk.io.locate('dotnet'))
          ? 'The .NET SDK is needed to read C#, and dotnet is not on the PATH: install it, or name where it is in Settings > Tools > .NET'
          : `dotnet ${args.join(' ')} did not work: ${firstOf(ran.err || ran.out)}`,
      );
    }
    return ran.out;
  };
  const version = (await said('--version')).trim();
  const [sdks, runtimes] = await Promise.all([said('--list-sdks'), said('--list-runtimes')]);
  const own = partsIn(sdks).find(one => one.version === version);
  const runtime = runtimeFor(version, partsIn(runtimes));
  if (!own || !runtime) {
    throw new Error(`The .NET SDK ${version} was not found where dotnet says it is`);
  }
  const compiler = join(own.folder, version, 'Roslyn', 'bincore');
  const at = join(folder, nameOf(version));
  let making = made.get(at);
  if (!making) {
    making = compiled(sdk, within, { file: at, folder, compiler, runtime: join(runtime.folder, runtime.version) });
    made.set(at, making);
    making.catch(() => made.delete(at));
  }
  await making;
  const ran = await sdk.io.run(
    sdk.command,
    [
      'exec',
      '--runtimeconfig',
      join(compiler, 'csc.runtimeconfig.json'),
      at,
      compiler,
      join(own.folder, '..'),
      root,
      file,
    ],
    { ...within, timeoutMs: READING },
  );
  if (ran.code !== 0) {
    /* one that is gone or broken is made again the next time */
    made.delete(at);
    throw new Error(`The C# source could not be read: ${firstOf(ran.err)}`);
  }
  return JSON.parse(ran.out) as unknown;
}
/* the folder of an item: its own, or the one its file is in */
async function folderOf(sdk: Sdk, file: string): Promise<string> {
  const isFolder = await sdk.io.files.list(file).then(
    () => true,
    () => false,
  );
  return isFolder ? file : file.replace(/[\\/][^\\/]*$/, '');
}
