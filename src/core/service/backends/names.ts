/* The names of the backends, which a page reads to know which one a visit asks for before it loads any of them
   (client/common/connect.ts): this file imports nothing, so that knowing a name loads no backend. */
/* whether the pages are the published online version (build.mjs, PLICEA_PUBLISH=1; etalii.adp spec 105, FR-002): its pages
   start on a clone, and the backends that start from the example archive are not in them */
declare const PLICEA_PUBLISH: boolean | undefined;
/* the backends by the name a visit asks for them with: ?backend=memory, browser, loopback, empty, slow, hosted,
   workspace, admin, administration or clone. slow takes what it does after a colon: slow:1500 for the delay, slow:offline, slow:read-only. workspace is
   what a page starts with that the program on a person's computer served, admin what a page of its administration
   portal starts with, and administration what the administration portal of the online version starts with: the example
   data folder, in the page. */
export const BACKENDS = [
  'memory',
  'browser',
  'loopback',
  'empty',
  'slow',
  'hosted',
  'workspace',
  'admin',
  'administration',
  'clone',
] as const;
export type BackendName = (typeof BACKENDS)[number];
/* the backends that no visit asks for, which a page makes itself: guest, the drawing a collaboration shares, made by
   the shared view from what the host sends (spec 102) */
export const MADE_BY_PAGES = ['guest'] as const;
export const DEFAULT_BACKEND: BackendName =
  typeof PLICEA_PUBLISH !== 'undefined' && PLICEA_PUBLISH ? 'clone' : 'memory';
