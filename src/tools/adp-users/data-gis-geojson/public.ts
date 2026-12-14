/* What of GeoJSON data another tool may use, on either side (etalii.adp spec 110, FR-027): its kind, which a map
   view's layers are items of. What every map draws with is the tool library-geo's (library-geo/); what only a page or only the
   service may use is in client/public.ts and service/public.ts. */
export { kind } from './tool';
