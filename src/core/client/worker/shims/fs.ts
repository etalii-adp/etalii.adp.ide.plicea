/* `node:fs` in the worker of the online version (etalii.adp spec 105, research R2): `watch` hears what the program and git
   wrote through the browser's file system (shims/current.ts); `promises` is shims/fs-promises.ts. Nothing reads a file
   at once there, so the calls that would wait for one refuse. */
import * as promises from './fs-promises';
import { watchOf, type Listener, type Watcher } from './current';

export { promises };
export const constants = promises.constants;
export type FSWatcher = Watcher;

/* Watches a folder of the online version's file system, as node:fs does. */
export function watch(
  folder: string,
  options: { recursive?: boolean; persistent?: boolean } | Listener,
  listener?: Listener,
): Watcher {
  const told = typeof options === 'function' ? options : listener;
  const recursive = typeof options === 'object' && Boolean(options.recursive);
  return watchOf(folder, recursive, told ?? (() => undefined));
}

const notAtOnce = (name: string) => (): never => {
  throw new Error(`The online version reads no file at once (${name}).`);
};
export const existsSync = notAtOnce('existsSync');
export const readdirSync = notAtOnce('readdirSync');
export const statSync = notAtOnce('statSync');
export const readFileSync = notAtOnce('readFileSync');
/* a trace of git's starts (PLICEA_GIT_TRACE) is not written in a browser */
export const appendFileSync = (): void => undefined;

// oxlint-disable-next-line import/no-default-export -- a module of Node is imported as one thing too
export default { promises, constants, watch, existsSync, readdirSync, statSync, readFileSync, appendFileSync };
