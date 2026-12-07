/* `node:child_process` in the worker of the showcase: nothing is started there. git's rows are answered by the browser
   runner (useGitRunner), so this is reached only by a mistake, which says so. */
const none = (): never => {
  throw new Error('The showcase starts no program.');
};
export const execFile = none;
export const spawn = none;
export const spawnSync = none;
export default { execFile, spawn, spawnSync };
