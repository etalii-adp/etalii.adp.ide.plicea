/* The types of tool-needs.mjs, for the tests that read what tools depend on (test/unit/tool-interface.test.ts). */
export interface NeedSaid {
  tool: string;
  range: string;
  optional?: true;
}
export function needsIn(text: string): NeedSaid[];
export function librariesIn(text: string): string[];
export function statementOf(folder: string): string;
export const DISK_PARTS: readonly (readonly [string, string])[];
export function diskPartsOf(folder: string): (readonly [string, string])[];
