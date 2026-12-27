/* The types of framing.mjs, for the test that holds it (test/unit/desktop-framing.test.ts): what it reads of what
   Electron says of a request and of the window. */
export interface RequestSaid {
  readonly resourceType?: string;
  readonly webContentsId?: number;
  readonly url: string;
  readonly frame?: { readonly url: string; readonly parent: { readonly url: string } | null } | null;
}
export function isBookmarkFrame(
  details: RequestSaid,
  window: { readonly webContents: { readonly id: number } } | null,
): boolean;
export function unframed(
  headers: Readonly<Record<string, readonly string[]>> | undefined,
): Record<string, readonly string[]> | undefined;
export function withoutFrameAncestors(policy: string): string;
