/* The files face of the IDE's input and output (etalii.adp spec 116, FR-006, part E): what a tool's backend may ask of
   the files of the computer the program runs on, each by an absolute path the program gave it (a project's folder, its
   repository), and nothing that writes. No other tool imports node:fs (scripts/checks.mjs); it asks here. */
import { readFile, realpath, stat } from 'node:fs/promises';
import { isAbsolute } from 'node:path';

/* a path the program gave: absolute, and with no step up out of where it leads */
const given = (path: string): string => {
  if (!isAbsolute(path) || path.split(/[\\/]/).includes('..'))
    throw new Error(`${path} is no path the program gave: a tool reads files by the absolute paths it is given`);
  return path;
};

export const files = {
  /* what the path is, with every link followed */
  real: (path: string): Promise<string> => realpath(given(path)),
  /* whether it is there, and what it is */
  about: (path: string) => stat(given(path)),
  /* what it holds */
  read: (path: string): Promise<Buffer> => readFile(given(path)),
};
