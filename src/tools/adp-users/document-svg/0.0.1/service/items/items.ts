/* The elements of an SVG drawing as Link and search list them (src/core/platform/service/items.ts): each by its id in
   the file, named by its title, its text or its id, under the groups it is in. One that has no id gets one once it is
   linked; one renamed elsewhere takes the new name as its title, and one given another id takes it here too, with what
   refers to it. Nothing here reads a disk. */
import type { ItemsForm, LinkableItem } from '../../../../../../core/platform/service/items';
import { setId, setTitle } from '../../format/elements';
import { kindOf, nameOf, readSvg, type SvgNode } from '../../format/read';

const ID = /^[A-Za-z_][\w.-]*$/;

export const items: ItemsForm<string> = {
  read: text => text,
  write: text => text,
  items(text) {
    const { root, fault } = readSvg(text);
    if (fault || !root) {
      return [];
    }
    const found: LinkableItem[] = [];
    const list = (node: SvgNode, path: readonly string[]): void => {
      for (const child of node.children.filter(one => one.drawn)) {
        const name = nameOf(child);
        found.push({
          key: child.key,
          ...(ID.test(child.key) ? { id: child.key } : {}),
          name,
          path: [...path],
          what: kindOf(child),
        });
        list(child, [...path, name]);
      }
    };
    list(root, []);
    return found;
  },
  update(text, { key, newId, name }) {
    const { byKey, fault } = readSvg(text);
    const node = byKey.get(key);
    if (fault || !node?.parent) {
      return undefined;
    }
    try {
      const now = newId === undefined ? text : setId(text, key, newId);
      return name === undefined ? now : setTitle(now, newId ?? key, name);
    } catch {
      return undefined;
    }
  },
  accepts: id => ID.test(id),
};
