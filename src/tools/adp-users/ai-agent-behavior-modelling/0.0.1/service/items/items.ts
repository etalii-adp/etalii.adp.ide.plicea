/* The nodes of a behavior model as Link lists them (src/core/platform/service/items.ts): every node, with the nodes
   above it as its path. A node is known in its file by its place in the tree, which changes when nodes move, so the id
   it shares with items of other documents is kept on the file's line of links (format/body.ts), which every edit keeps
   in step with the places: until it is linked a node is offered by its place, and one that was linked and renamed
   elsewhere takes the name here too. */
import {
  placedKey,
  placeOfKey,
  type ItemsForm,
  type LinkableItem,
} from '../../../../../../core/platform/service/items';
import { readBehavior } from '../../format/body';
import type { AbmNode, Behavior } from '../../format/abm-shapes';
import { setLabel, withLinks } from '../../format/edit';
import { kindOf } from '../../format/kinds';

/* what an id of a linked node may be: what the line of links holds */
const ID = /^[0-9a-z]{1,40}$/;

const pathOf = (behavior: Behavior, node: AbmNode): string[] => {
  const parent = node.parent ? behavior.byId.get(node.parent) : undefined;
  return parent ? [...pathOf(behavior, parent), parent.label] : [];
};

export const items: ItemsForm<string> = {
  read: text => text,
  write: text => text,
  items: text => {
    const behavior = readBehavior(text);
    return behavior.nodes.map((node): LinkableItem => {
      const id = behavior.links.get(node.id);
      return {
        key: id ?? placedKey(node.id),
        ...(id ? { id } : {}),
        name: node.label,
        path: pathOf(behavior, node),
        what: kindOf(node.kind).menu,
      };
    });
  },
  update: (text, update) => {
    const behavior = readBehavior(text);
    const place = placeOfKey(update.key);
    const node = behavior.nodes.find(one =>
      place !== undefined ? one.id === place && !behavior.links.has(one.id) : behavior.links.get(one.id) === update.key,
    );
    if (!node) {
      return undefined;
    }
    let now = text;
    if (update.name !== undefined && update.name.trim() && update.name !== node.label) {
      const renamed = setLabel(now, node.id, update.name);
      if (renamed.refused === undefined) {
        now = renamed.text;
      }
    }
    if (update.newId) {
      const links = new Map(readBehavior(now).links);
      links.set(node.id, update.newId);
      now = withLinks(now, links);
    }
    return now;
  },
  accepts: id => ID.test(id),
};
