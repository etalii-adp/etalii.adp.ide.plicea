/* Where the layers of a map are once somebody else changed it: each is named by its place, and known again by its id, or
   by its name where it has none; a feature that is marked (f.<layer>.<feature>) goes where its layer goes. */
import { type Followed, followWords } from '../../../../../core/client/portal/tool/kit';
import type { MapDocument } from '../document';

const followLayers = followWords<MapDocument>(doc =>
  doc.layers.map(({ id, name }, at) => [`l.${at}`, id ?? name, !!id] as const),
);

export const followElements: Followed<MapDocument> = (from, to) => {
  const moves = followLayers(from, to);
  return {
    still: moves.still,
    at: element => {
      const [, layer, feature] = /^f\.(\d+)(\..*)$/.exec(element) ?? [];
      if (layer === undefined) {
        return moves.at(element);
      }
      const at = moves.at(`l.${layer}`);
      return at && `f.${at.slice(2)}${feature}`;
    },
  };
};
