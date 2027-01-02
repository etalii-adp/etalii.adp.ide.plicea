export interface TestCommand {
  run: string;
  args: string[];
  env: Record<string, string>;
}
export const PARTS: Record<string, unknown[]>;
export const BY_HAND: Record<string, string>;
export function testsOfPart(part: string): TestCommand[];
export function everyTest(): TestCommand[];
export function scriptsOfParts(): string[];
