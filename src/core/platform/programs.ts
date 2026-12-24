/* Which program a tool runs where a person named one in its settings (Peter, 2026-12-22): the dotnet, node or cargo of a
   path on the person's own computer, or the one on the PATH where none is named; and the environment variables its
   settings add. What is said here holds of every such tool, and says nothing of what a program is for. */

/* what is read of a computer to find a program: ide-io's faces as far as they are asked (service/tool-service.ts) */
interface Reading {
  readonly home: string;
  readonly files: { readFrom: (path: string, at: number, length?: number) => Promise<Uint8Array> };
}

/** The program a tool runs, and the folders that come first on the PATH of what it starts, so that a script it runs
    finds the same one. */
export interface ProgramNamed {
  readonly command: string;
  readonly path: readonly string[];
}

const folderOf = (path: string): string => path.slice(0, Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')));
const isWhole = (path: string): boolean => /^(?:[a-z]:[\\/]|[\\/])/i.test(path);

/** The program of a name a setting says: the one on the PATH where it says nothing or the name alone, else the one its
    whole path leads to, which may be the program or the folder it is in, may start with ~ for the person's home
    folder, and may stand in the quotes Windows copies a path with. Refused in words where it leads to none. */
export async function programNamed(io: Reading, said: unknown, name: string): Promise<ProgramNamed> {
  const typed =
    typeof said === 'string'
      ? said
          .trim()
          .replace(/^"(.*)"$/, '$1')
          .trim()
      : '';
  if (!typed || typed === name) {
    return { command: name, path: [] };
  }
  const whole = typed.replace(/^~(?=[\\/]|$)/, () => io.home).replace(/(?<=[^\\/:])[\\/]+$/, '');
  if (!isWhole(whole)) {
    throw new Error(`${typed} is no whole path to ${name}: it starts at the root of a disk, or with ~ for your home.`);
  }
  const separator = whole.includes('\\') ? '\\' : '/';
  const own = whole.slice(folderOf(whole).length + 1).toLowerCase();
  const candidates = [
    ...(own === name ? [whole, `${whole}.exe`] : own === `${name}.exe` ? [whole] : []),
    whole + separator + name,
    `${whole}${separator}${name}.exe`,
  ];
  for (const command of candidates) {
    /* a folder, and a file that is not there, have nothing to read */
    const first = await io.files.readFrom(command, 0, 1).catch(() => new Uint8Array());
    if (first.length) {
      return { command, path: [folderOf(command)] };
    }
  }
  throw new Error(`${typed} leads to no program called ${name}.`);
}

/* a name the environment of a program takes */
const VARIABLE = /^[^\s=\0]+$/;
/** Why what was typed is no name of an environment variable; undefined where it is one. */
export const variableRefused = (name: string): string | undefined =>
  VARIABLE.test(name.trim()) ? undefined : `${name} is no name of an environment variable: it has no spaces and no =.`;

/** The environment variables a setting lists, as the Settings dialog keeps a list of entries: a name and a value each.
    One without a name, or with one that is none, is left out. */
export function variablesIn(said: unknown): Record<string, string> {
  if (typeof said !== 'string' || !said) {
    return {};
  }
  let read: unknown;
  try {
    read = JSON.parse(said);
  } catch {
    return {};
  }
  return Object.fromEntries(
    (Array.isArray(read) ? (read as unknown[]) : []).flatMap(one => {
      const { name, value } = (one ?? {}) as { name?: unknown; value?: unknown };
      return typeof name === 'string' && VARIABLE.test(name.trim())
        ? [[name.trim(), typeof value === 'string' ? value : ''] as const]
        : [];
    }),
  );
}
