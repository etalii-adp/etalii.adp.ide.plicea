/* The version of Plicea and the commit it is built from, as the build writes them in (build.mjs, PLICEA_VERSION and
   PLICEA_COMMIT): a release's tag without its v, such as 0.1.3-preview.2; between releases what git describe says, such
   as 0.1.3-preview.2-4-g1a2b3c4; and in code that no build wrote them in, such as a unit test, "dev". The tag is the one
   source of the version: no file holds it by hand. */
declare const PLICEA_VERSION: string | undefined;
declare const PLICEA_COMMIT: string | undefined;

export const VERSION: string = typeof PLICEA_VERSION === 'string' && PLICEA_VERSION ? PLICEA_VERSION : 'dev';
export const COMMIT: string = typeof PLICEA_COMMIT === 'string' ? PLICEA_COMMIT : '';
