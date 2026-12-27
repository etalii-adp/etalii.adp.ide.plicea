/* The types of releases.mjs, for the test that holds it (test/unit/desktop-releases.test.ts). */
export interface Release {
  readonly tag_name: string;
  readonly prerelease: boolean;
  readonly draft: boolean;
  readonly html_url: string;
}
export function compare(a: string, b: string): number;
export function newest(
  releases: readonly Release[] | undefined,
  current: string,
): { version: string; url: string } | undefined;
