/* What is added to a glTF scene, and the menu of its parts. */
import { type GltfRead, changed } from '../../gltf-adapter';
import { addMaterial, addNode, duplicateNode, removeNodes } from '../../../../gltf/nodes';
import { nodesAmong, removeAnimation } from '../../../../gltf/edit';
import { type Working, why } from '../../adapter';
import { KEYS, type MenuEntry } from '../../../../../../../../core/client/portal/tool/kit';
import { keyOf } from '../../../../gltf/read';
import type { GltfEditsParts } from './gltf-edits';

/** What the rest of it takes of this. */
export interface GltfMenuParts {
  readonly add: (text: string, entry: string, picked: readonly string[]) => { text: string; keys: readonly string[] };
  readonly menu: (_text: string, parsed: GltfRead, keys: readonly string[], working: Working) => MenuEntry[];
}

/** What is added to a glTF scene, and the menu of its parts. */
export function makeGltfMenu(glb: boolean, { editPart, edit }: GltfEditsParts): GltfMenuParts {
  function add(text: string, entry: string, picked: readonly string[]): { text: string; keys: readonly string[] } {
    return changed(glb, text, json => {
      if (entry === 'material') {
        return addMaterial(json, `Material ${(json.materials?.length ?? 0) + 1}`, {
          baseColor: [0.6, 0.6, 0.6, 1],
          metallic: 0,
          roughness: 0.5,
        });
      }
      if (entry === 'node') {
        return addNode(json, nodesAmong(picked)[0] ?? '', { name: `Node ${(json.nodes?.length ?? 0) + 1}` });
      }
      throw new Error(`The Toolbox has no "${entry}".`);
    });
  }
  function menu(_text: string, parsed: GltfRead, keys: readonly string[], working: Working): MenuEntry[] {
    const nodes = nodesAmong(keys);
    const first = keys[0] ?? '';
    const adds = (label: string, entry: string, icon: string): MenuEntry => ({
      label,
      icon,
      disabled: working.locked || !parsed.json,
      action: () => {
        let made: readonly string[] = [];
        void working
          .change(
            (box, where) => {
              const added = add(
                box.text,
                entry,
                keys.flatMap(key => where.at(key) ?? []),
              );
              box.text = added.text;
              made = added.keys;
            },
            () => made[0] ?? '',
          )
          .catch((error: unknown) => {
            working.host.problems.failed(working.item, why(error));
          });
      },
    });
    const entries: MenuEntry[] = [adds('Add Node', 'node', 'shape-box'), adds('Add Material', 'material', 'palette')];
    if (nodes.length) {
      const node = nodes[0] ?? '';
      const camera = parsed.json?.nodes?.[Number(node.split('/')[1])]?.camera;
      entries.push(
        '-',
        {
          label: 'Look at It',
          icon: 'target',
          action: () => {
            working.frame(nodes);
          },
        },
        ...(camera === undefined
          ? []
          : [
              {
                label: 'Look Through This Camera',
                icon: 'eye',
                action: () => {
                  working.through(keyOf('cameras', camera));
                },
              } satisfies MenuEntry,
            ]),
        {
          label: 'Duplicate',
          icon: 'copy',
          disabled: working.locked,
          action: () => {
            editPart(working, node, duplicateNode);
          },
        },
        {
          label: nodes.length > 1 ? `Remove ${nodes.length} Nodes` : 'Remove',
          icon: 'x',
          shortcut: KEYS.remove,
          disabled: working.locked,
          action: () => {
            edit(working, (now, where) => removeNodes(now, where.all(nodes)), false);
          },
        },
      );
    } else if (first.startsWith('animations/')) {
      entries.push('-', {
        label: 'Delete Animation',
        icon: 'x',
        disabled: working.locked,
        action: () => {
          edit(working, (now, where) => removeAnimation(now, where.one(first)), false);
        },
      });
    }
    return entries;
  }
  return { add, menu };
}
