/* The types of winget.mjs, for the test that holds it (test/unit/winget.test.ts). */
export const PRODUCT_CODE: string;
export function folderOf(product: string, version: string): string;
export function manifests(of: {
  product: string;
  version: string;
  sha256: string;
  date: string;
}): Record<string, string>;
