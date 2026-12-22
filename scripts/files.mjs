/* Reading and writing files for the scripts, by a path that is put together while they run. Each refuses a path that
   climbs with .., as src/core/files.ts does for the program and for the same reason. A script that is given a
   folder resolves it first. */
import { readFileSync, writeFileSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';

const climbs = path => new Error(`${path} climbs out of its folder with .., and is not opened.`);

export async function readText(path) {
  if (path.split(/[\\/]/).includes('..')) {
    throw climbs(path);
  }
  return readFile(path, 'utf8');
}
export function readTextNow(path) {
  if (path.split(/[\\/]/).includes('..')) {
    throw climbs(path);
  }
  return readFileSync(path, 'utf8');
}
export function readBytesNow(path) {
  if (path.split(/[\\/]/).includes('..')) {
    throw climbs(path);
  }
  return readFileSync(path);
}
export async function writeText(path, text) {
  if (path.split(/[\\/]/).includes('..')) {
    throw climbs(path);
  }
  await writeFile(path, text);
}
export function writeTextNow(path, text) {
  if (path.split(/[\\/]/).includes('..')) {
    throw climbs(path);
  }
  writeFileSync(path, text);
}
