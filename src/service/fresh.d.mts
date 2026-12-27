/* The types of fresh.mjs, for the test that holds it (test/unit/fresh.test.ts). */
export const PROGRAM: string;
export const BUILT_FROM: readonly string[];
export const WRITTEN: readonly string[];
/* why the program has to be built again, and an empty text where it need not */
export function stale(root: string): string;
