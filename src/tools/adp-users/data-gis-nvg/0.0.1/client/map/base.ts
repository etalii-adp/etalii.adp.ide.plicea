/* The base layer of the map of NATO Vector Graphics data, chosen as GeoJSON data's is, on the menu beside the zoom and
   on a row of the Properties (data-gis-geojson's basesMenu and baseChoice), and kept as the key base of its entry in the
   .adp: one step of Undo, the same in every clone (etalii.adp spec 117, FR-027, FR-028). */
import type { Item, ToolHost } from '../../../../../../core/client/portal/tool/kit';

/** Chooses the base layer of an item's map; none for what the Settings say. */
export const chooseBase = (host: ToolHost, item: Item, id: string | undefined): void => {
  if ((item.entryKeys?.base ?? '') === (id ?? '')) {
    return;
  }
  void host.hierarchy.act(host.hierarchy.setEntryKey(item, 'base', id ?? ''));
};
