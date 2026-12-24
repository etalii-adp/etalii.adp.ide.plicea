/* Reading and writing files for the scripts, by a path that is put together while they run. Each refuses a path that
   climbs with .., as src/core/files.ts does for the program and for the same reason. A script that is given a
   folder resolves it first. */
import { readFileSync, writeFileSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';

const climbs = path => new Error(`${path} climbs out of its folder with .., and is not opened.`);

/* Reads a text file, refusing a path that climbs out of its folder with `..`. */
export async function readText(path) {
  if (path.split(/[\\/]/).includes('..')) {
    throw climbs(path);
  }
  return readFile(path, 'utf8');
}
/* Reads a text file at once, refusing a path that climbs out of its folder with `..`. */
export function readTextNow(path) {
  if (path.split(/[\\/]/).includes('..')) {
    throw climbs(path);
  }
  return readFileSync(path, 'utf8');
}
/* Reads the bytes of a file at once, refusing a path that climbs out of its folder with `..`. */
export function readBytesNow(path) {
  if (path.split(/[\\/]/).includes('..')) {
    throw climbs(path);
  }
  return readFileSync(path);
}
/* Writes a text file, refusing a path that climbs out of its folder with `..`. */
export async function writeText(path, text) {
  if (path.split(/[\\/]/).includes('..')) {
    throw climbs(path);
  }
  await writeFile(path, text);
}
/* Writes a text file at once, refusing a path that climbs out of its folder with `..`. */
export function writeTextNow(path, text) {
  if (path.split(/[\\/]/).includes('..')) {
    throw climbs(path);
  }
  writeFileSync(path, text);
}
