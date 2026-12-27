/* The types of checks-single.mjs, for the test that holds it (test/unit/single-use.test.ts). */
export function singleUsesIn(texts: Readonly<Record<string, string>>, allowed: object): string[];
/* each export that one tool alone uses, with that tool */
export function usedByOneTool(texts: Readonly<Record<string, string>>): Map<string, string>;
