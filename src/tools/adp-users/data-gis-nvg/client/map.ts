/* What the template map.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import type { GeoFeature } from '../../library-geo/public';

/* the name under which this browser keeps whether the maps of NVG data say the labels of their elements (host.shell.look):
   they do unless it was turned off with the button beside the search (Peter, 2026-12-18) */
export const LABELS_LOOK = 'nvg-labels';

export const says = (feature: GeoFeature, looked: string): boolean =>
  !looked ||
  Object.values(feature.properties).some(value => String(value).toLowerCase().includes(looked)) ||
  feature.id.toLowerCase().includes(looked);
