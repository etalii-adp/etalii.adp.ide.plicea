/* The types of checks-paths.mjs, for the tests that call it. */
export function goneIn(file: string, text: string, there: ReadonlySet<string>): string[];
export function placesOf(files: readonly string[]): Set<string>;
export function gonePaths(): string[];
