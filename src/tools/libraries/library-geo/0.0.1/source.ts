/* The sources of features a map view takes its layers from (etalii.adp spec 117, FR-049, contracts/geo-source.md): a
   tool whose documents hold places offers one, by the name of its kind, when its code is loaded, so that a map view
   reads and changes its documents without being made of that tool. GeoJSON data is one; NATO Vector Graphics data
   another. Nothing here reads a disk. */
import type { KindName } from '../../../../core/platform/shapes';
import type { GeoFeature, Geometry } from './geojson';

/* what a map view changes of the document of a layer: a feature drawn, one moved or reshaped, ones taken away */
export type GeoEdit =
  | { readonly add: Geometry }
  | { readonly reshape: string; readonly geometry: Geometry }
  | { readonly delete: readonly string[] };

/* what of a feature says how it is linked: its id and its properties */
export interface LinkedFeature {
  readonly id: string;
  readonly properties: Readonly<Record<string, unknown>>;
}

export interface GeoSource {
  /* the name of the kind whose documents it reads, as the catalogue has it */
  readonly kind: KindName;
  /* whether the document is the text of the file, which is changed as { text } */
  readonly text?: boolean;
  /* what a document starts as that is not there yet */
  empty: () => unknown;
  /* the features of a document, each with what a filter reads of it as its properties; none for one that cannot be
     read. A map says the zoom it shows them at, where what they are drawn as depends on it (a tactical graphic). */
  features: (doc: unknown, view?: { readonly zoom: number }) => readonly GeoFeature[];
  /* changes a document (or its { text }) as asked, and answers the id of a feature that is added; refused with an
     Error that says why, the document unchanged */
  apply: (doc: unknown, edit: GeoEdit, shared: boolean) => string;
  /* how a feature is known as a linkable item of its document (ide-links): its key there, and the id other documents
     name it by, where it has one (on one element of what is drawn as several); its own id for both where not said */
  link?: (feature: LinkedFeature) => { key: string; id?: string | undefined };
}

const sources = new Map<KindName, GeoSource>();
const heard = new Set<() => void>();
/* offers a source; who listens is told, as a map view that showed a layer of its kind before it was there */
export function offerSource(source: GeoSource): void {
  if (sources.get(source.kind) === source) {
    return;
  }
  sources.set(source.kind, source);
  for (const one of heard) {
    one();
  }
}
/* the source of a kind, where one is offered */
export const sourceOf = (kind: KindName): GeoSource | undefined => sources.get(kind);
/* how a feature of a source is known as a linkable item of its document */
export const linkOf = (source: GeoSource, feature: LinkedFeature): { key: string; id?: string | undefined } =>
  source.link?.(feature) ?? { key: feature.id, id: feature.id };
/* the kinds that offer one */
export const sourceKinds = (): readonly KindName[] => [...sources.keys()];
/* tells changed whenever a source is offered, or its features have more to show (as pictures that came); answers how
   to stop */
export function hearSources(changed: () => void): () => void {
  heard.add(changed);
  return () => void heard.delete(changed);
}
export const sourcesChanged = (): void => {
  for (const one of heard) {
    one();
  }
};
