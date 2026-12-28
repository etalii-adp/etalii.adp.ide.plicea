/* `node:os` in the worker of the online version (etalii.adp spec 105, research R2): fixed values, since a browser has no
   home folder and no name of its own. */
export const homedir = (): string => '/home';
export const hostname = (): string => 'online';
export const tmpdir = (): string => '/tmp';
export const platform = (): string => 'browser';
export const EOL = '\n';
export const availableParallelism = (): number => 1;
// oxlint-disable-next-line import/no-default-export -- a module of Node is imported as one thing too
export default { homedir, hostname, tmpdir, platform, EOL, availableParallelism };
