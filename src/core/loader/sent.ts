/* A tool the host of a collaboration sends a guest whose Plicea does not have it (etalii.adp spec 102): the package of
   the version the host's project runs, as the texts of its files. The guest's page asks the person first, and only then
   runs the code of it here, each side as an address of its own in the browser (Blob), with what it takes of Plicea lent
   to it as to any version of a tool that is loaded (loaded.ts). Reading what was sent runs nothing. */
import { faceOwner, importsRefused, lendFaces, lendFor, lentNow } from './loaded';
import { packageRefused, saidNow, type ToolPackage } from './package-said';
import type { LoadedTool } from './tool-sets';
import { present } from '../platform/present';

/* a package as it is sent: its tool.json, and the text of each file of it that a guest runs or shows, by its name */
export interface ToolSent {
  readonly package: ToolPackage;
  readonly files: Readonly<Record<string, string>>;
}
/* the most tools one answer holds: the one that was asked for, and those it needs */
const MOST_SENT = 20;

/* the files of a package that a guest is sent: the code of both its sides, and its styles; never the code of its worker
   or of the services it answers, which no guest runs */
export const filesSent = ({ client, service, style, chunks }: ToolPackage): string[] =>
  [client, service, style, ...(chunks ?? [])].filter(file => file !== undefined);

/** The packages an answer of the host holds; an Error with a sentence where it is none. */
export function sentIn(text: string): readonly ToolSent[] {
  let read: unknown;
  try {
    read = JSON.parse(text);
  } catch {
    read = undefined;
  }
  if (!Array.isArray(read) || !read.length || read.length > MOST_SENT) {
    throw new Error('What the host sent is no tool.');
  }
  for (const one of read as Array<Partial<ToolSent> | null>) {
    const refused = packageRefused(one?.package);
    if (refused) {
      throw new Error(`What the host sent is no tool. ${refused}`);
    }
    const { package: said } = one as ToolSent;
    const files: Partial<Record<string, unknown>> = one?.files ?? {};
    const missing = filesSent(said).find(file => typeof files[file] !== 'string');
    if (missing) {
      throw new Error(`The host sent ${said.tool} without its ${missing}.`);
    }
  }
  return read as ToolSent[];
}

/* the address of a text of code in this browser */
const blobOf = (text: string): string => URL.createObjectURL(new Blob([text], { type: 'text/javascript' }));

/* The address a file of a package is run at. The files it loads beside it are named by theirs, since an address of a
   text has nothing beside it. */
function addressOf(sent: ToolSent, file: string, addresses: Map<string, string>, address: typeof blobOf): string {
  const known = addresses.get(file);
  if (known !== undefined) {
    if (!known) {
      throw new Error(`the files of ${sent.package.tool} load each other in a circle.`);
    }
    return known;
  }
  addresses.set(file, '');
  const text = present(sent.files[file], file).replace(
    /(["'])\.\/([\w.-]+\.js)\1/g,
    (whole, quote: string, name: string) =>
      sent.package.chunks?.includes(name) ? `${quote}${addressOf(sent, name, addresses, address)}${quote}` : whole,
  );
  const made = address(text);
  addresses.set(file, made);
  return made;
}

/** Runs the code of one side of each package, when it is asked for, by tool: what it takes of Plicea is lent first, and
    a side that takes what this Plicea does not lend is refused before its code runs. */
export function sidesOf<Side>(
  sent: readonly ToolSent[],
  side: 'client' | 'service',
  address: (text: string) => string = blobOf,
): ReadonlyMap<string, () => Promise<Side>> {
  return new Map(
    sent.flatMap(one => {
      const { tool, imports, [side]: file } = one.package;
      if (!file) {
        return [];
      }
      let coming: Promise<Side> | undefined;
      const run = async (): Promise<Side> => {
        await lendFor(imports?.[side]);
        const refused = importsRefused(imports?.[side], lentNow());
        if (refused) {
          throw new Error(`${tool} is not run: ${refused}`);
        }
        return (await import(/* @vite-ignore */ addressOf(one, file, new Map(), address))) as Side;
      };
      return [[tool, () => (coming ??= run())] as const];
    }),
  );
}

/* what the service side of a package holds of what a set is made of (packaged.ts, ServiceSide) */
type Side = Partial<Omit<LoadedTool, 'package' | 'shared'>> & {
  readonly tool?: LoadedTool['shared'];
  readonly faces?: Readonly<Record<string, object>>;
};

/** Loads the service side of each package: the tools as a set takes them in (setWithLoaded). */
export async function loadedOfSent(
  sent: readonly ToolSent[],
  address?: (text: string) => string,
): Promise<readonly LoadedTool[]> {
  const sides = sidesOf<Side>(sent, 'service', address);
  lendFaces(name => {
    const side = sides.get(faceOwner(name) ?? '');
    return side?.().then(made => made.faces?.[name]);
  });
  return Promise.all(
    sent.map(async one => {
      const { tool } = one.package;
      const made = await sides.get(tool)?.();
      const shared = made?.tool && saidNow(tool, made.tool);
      if (!shared || (shared.kind && shared.kind.name !== tool)) {
        throw new Error(`The code of ${tool} says it is another tool.`);
      }
      return {
        package: one.package,
        shared,
        ...(made.service ? { service: made.service } : {}),
        ...(made.reads ? { reads: made.reads } : {}),
        ...(made.reader ? { reader: made.reader } : {}),
        code: {
          key: `${tool}@${one.package.version} sent`,
          text: () => Promise.resolve(one.files[one.package.service ?? ''] ?? ''),
        },
      };
    }),
  );
}
