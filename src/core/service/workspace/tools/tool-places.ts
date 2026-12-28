/* What the levels of the settings say of the places tools are found in, the folder a line of them names, and what the
   package of a tool holds as a hash (tool-loading.ts). */
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { inFolder, readBytes, readdir } from '../../../files';
import { levelledValueRefused, locationsIn } from '../../../storage/rules';

/* a value of a level, as the JSON text a level's file holds it */
export const valueOf = (level: Record<string, string>, key: string): unknown => {
  const text = level[key];
  if (text === undefined) {
    return undefined;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
};
/* the places a key names, as the first of the levels that says them says them */
export const placesIn = (levels: ReadonlyArray<Record<string, string>>, key: string): string[] => {
  for (const level of levels) {
    const value = valueOf(level, key);
    if (value !== undefined && !levelledValueRefused(key, value)) {
      return locationsIn(value);
    }
  }
  return [];
};
/* what a package holds, as a hash of the files of its folder by their names: its tool.json, its code and its styles */
export async function hashOf(folder: string): Promise<string> {
  const hash = createHash('sha256');
  const entries = await readdir(folder, { withFileTypes: true }).catch(() => []);
  for (const entry of entries.filter(one => one.isFile()).sort((one, other) => (one.name < other.name ? -1 : 1))) {
    hash.update(entry.name + '\0');
    hash.update(await readBytes(inFolder(folder, entry.name)).catch(() => ''));
  }
  return hash.digest('hex').slice(0, 16);
}
/* a folder as a line names it: from the person's home folder where it starts with ~ */
export const folderOf = (line: string): string =>
  resolve(line === '~' || /^~[\\/]/.test(line) ? homedir() + line.slice(1) : line);
