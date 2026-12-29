/* The types of tool-needs.mjs, for the tests that read what tools depend on (test/unit/tool-interface.test.ts). */
export interface NeedSaid {
  tool: string;
  range: string;
  optional?: true;
}
export const USUAL_RANGE: string;
export function needsIn(text: string): NeedSaid[];
export function runsOnIn(text: string): string[] | undefined;
export function statementOf(folder: string): string;
export const DISK_PARTS: ReadonlyArray<readonly [string, string]>;
export function diskPartsOf(folder: string): Array<readonly [string, string]>;
/* a tool's folder holds a folder for each of its versions (src/tools/<set>/<tool>/<version>/) */
export function versionsOf(toolFolder: string): string[];
export function versionOf(toolFolder: string): string | undefined;
export function isTool(toolFolder: string): boolean;
export function toolSource(folder: string, version?: string): { tool: string; folder: string } | undefined;
export function versionless(file: string): string;
export function versioned(root: string, name: string): string;
