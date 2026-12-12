/* `node:os` in the worker of the online version (etalii.adp spec 105, research R2): fixed values, since a browser has no
   home folder and no name of its own. */
export const homedir = (): string => '/home';
export const hostname = (): string => 'online';
export const tmpdir = (): string => '/tmp';
export const platform = (): string => 'browser';
export const EOL = '\n';
export const availableParallelism = (): number => 1;
export default { homedir, hostname, tmpdir, platform, EOL, availableParallelism };
