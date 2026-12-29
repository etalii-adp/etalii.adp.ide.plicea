/* The types of checks.mjs, for the tests that hold it (test/unit/checks.test.ts, boundary.test.ts and
   unplaced-tools.test.ts). Each check says in words what it refuses. */
type Texts = Readonly<Record<string, string>>;
export interface ToolNamed {
  readonly name?: string;
  readonly folder: string;
  readonly type?: string;
  readonly opens?: string;
}
export function checkBoundary(): Promise<string[]>;
export function copiesIn(texts: Texts): string[];
export function coreReachesIn(texts: Texts, allowed: object): string[];
export function crossingsIn(texts: Texts, allowed: object): string[];
export function cyclesIn(texts: Texts): string[];
export function declarationsIn(texts: Texts): string[];
export function editsIn(texts: Texts): string[];
export function exampleNames(): Promise<string[]>;
export function findingsIn(file: string, source: string, names: readonly string[]): string[];
export function generatedIn(paths: readonly string[]): string[];
export function kindNamesIn(texts: Texts, named: readonly ToolNamed[], allowed?: object): string[];
export function layersIn(texts: Texts, allowed: object): string[];
export function outsideToolsIn(texts: Texts): string[];
export function sharedFoldersIn(texts: Texts): string[];
export function toolNames(root?: string): Promise<ToolNamed[]>;
export function toolSideIn(texts: Texts): string[];
export function twoWayIn(texts: Texts): string[];
