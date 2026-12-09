/* What of GeoJSON data another tool may use, on either side (etalii.adp spec 110, FR-027): its kind, which a map
   view's layers are items of. What every map draws with is the library geo's (_lib/geo/); what only a page or only the
   service may use is in client/public.ts and service/public.ts. */
export { kind } from './disk/tools-kind';
