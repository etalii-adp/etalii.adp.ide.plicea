/* The types of own-files.mjs, for the tests that read the examples as the build does. */
export function ownFiles(folder: string): Promise<string[]>;
export function copyOwn(folder: string, to: string): Promise<void>;
