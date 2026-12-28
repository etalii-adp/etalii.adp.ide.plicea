/* `node:child_process` in the worker of the online version: nothing is started there. git's questions are answered by the
   browser's git (useGit), so this is reached only by a mistake, which says so. */
const none = (): never => {
  throw new Error('The online version starts no program.');
};
export const execFile = none;
export const spawn = none;
export const spawnSync = none;
// oxlint-disable-next-line import/no-default-export -- a module of Node is imported as one thing too
export default { execFile, spawn, spawnSync };
