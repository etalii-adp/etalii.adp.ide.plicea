/* The types of open-source.mjs, for the test that holds it (test/unit/open-source.test.ts). */
export type RepositorySaid = string | { readonly url?: string; readonly directory?: string };
export type LicenseSaid = string | { readonly type: string };
export interface Manifest {
  readonly name: string;
  readonly homepage?: string;
  readonly repository?: RepositorySaid;
  readonly license?: LicenseSaid;
  readonly licenses?: readonly LicenseSaid[];
}
export interface Metafile {
  readonly outputs: Readonly<
    Record<string, { readonly inputs: Readonly<Record<string, { readonly bytesInOutput: number }>> }>
  >;
}
export interface Shipped {
  readonly name: string;
  readonly version?: string;
  readonly license: string;
}
export function bundledFolders(metafiles: readonly Metafile[], kept?: (output: string) => boolean): string[];
export function licenseOf(manifest: Partial<Manifest>): string;
export function packageFolderOf(file: string): string | null;
export function packageIn(
  named: string,
): Promise<{ name: string; version: string; description: string; website: string; license: string; text: string }>;
export function repositoryPage(repository: RepositorySaid | undefined): string;
export function shippedOfLock(
  lock: {
    readonly packages?: Readonly<
      Record<
        string,
        { readonly name?: string; readonly version?: string; readonly dev?: boolean; readonly license?: string }
      >
    >;
  },
  also?: readonly string[],
): Shipped[];
export function textFileOf(one: { readonly name: string; readonly version?: string }): string;
export function websiteOf(manifest: Manifest): string;
