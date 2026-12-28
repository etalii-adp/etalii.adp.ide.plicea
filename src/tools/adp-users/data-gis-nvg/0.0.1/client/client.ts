/* What the tool says of itself to the pages (src/core/client/contract/statement.ts, ToolClient): gathered by tools.mjs. NVG
   items are layers of map views as soon as this tool is there: it offers library-geo a source of features, whose code
   (layers.ts) is loaded the first time a map shows such a layer, which is drawn again once it came. */
import type { ToolClient } from '../../../../../core/client/contract/statement';
import { offerSource, sourcesChanged, type GeoSource } from '../../../../libraries/library-geo/0.0.1/public';
import { newExampleFile } from '../disk/starter';
import { kind } from '../tool';
import { settings } from './tool-settings';
import { properties, view, shows } from './view';

let loaded: GeoSource | undefined;
let loading: Promise<void> | undefined;
const load = (): Promise<void> =>
  (loading ??= import('./map/layers').then(({ nvgSource }) => {
    loaded = nvgSource;
    sourcesChanged();
  }));
offerSource({
  kind: kind.name,
  text: true,
  empty: newExampleFile,
  features: (doc, view) => {
    if (loaded) {
      return loaded.features(doc, view);
    }
    void load();
    return [];
  },
  apply: (doc, edit, shared) => {
    if (!loaded) {
      throw new Error('NATO Vector Graphics data is still being loaded: try again in a moment.');
    }
    return loaded.apply(doc, edit, shared);
  },
  /* an element is an item by its key (service/items), several points of it each a feature 'key#n', and linked by its
     uri, which the first point of several shows */
  link: feature => ({
    key: feature.id.replace(/#\d+$/, ''),
    id: /#(?!1$)\d+$/.test(feature.id) ? undefined : (feature.properties.uri as string | undefined),
  }),
});

export const tool = { view, shows, settings, properties } satisfies ToolClient;
