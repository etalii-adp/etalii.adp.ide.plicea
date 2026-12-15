/* What the tool says of itself to the pages (src/tools/_client/statement.ts, ToolClient): gathered by tools.mjs. NVG
   items are layers of map views as soon as this tool is there: it offers library-geo a source of features, whose code
   (layers.ts) is loaded the first time a map shows such a layer, which is drawn again once it came. */
import type { ToolClient } from '../../../_client/statement';
import { offerSource, sourcesChanged, type GeoSource } from '../../library-geo/public';
import { starter } from '../disk/starter';
import { kind } from '../tool';
import { settings } from './tool-settings';
import { properties, view, shows } from './view';

let loaded: GeoSource | undefined;
let loading: Promise<void> | undefined;
const load = (): Promise<void> =>
  (loading ??= import('./layers').then(({ nvgSource }) => {
    loaded = nvgSource;
    sourcesChanged();
  }));
offerSource({
  kind: kind.name,
  text: true,
  empty: starter,
  features: doc => {
    if (loaded) return loaded.features(doc);
    void load();
    return [];
  },
  apply: (doc, edit, shared) => {
    if (!loaded) throw new Error('NATO Vector Graphics data is still being loaded: try again in a moment.');
    return loaded.apply(doc, edit, shared);
  },
});

export const tool = { view, shows, settings, properties } satisfies ToolClient;
