/* What is wrong in the parts of a glTF file: its nodes, meshes, accessors and buffers. */
import { MOST, NEEDS_DECODER, SHOWN, type Say, type Unplaced, isIndex, isNumber, list, numbers } from '../places-of';
import { type GltfJson, type Json, isObject } from '../read';
import { asText } from '../../../../../../core/platform/texts/as-text';

/** What the rest of it takes of this. */
export interface FindInPartsParts {
  readonly say: Say;
  readonly refers: (value: unknown, to: keyof GltfJson, pointer: string, what: string, key?: string) => boolean;
  readonly used: Set<string>;
  readonly found: Unplaced[];
}

/** What is wrong in the parts of a glTF file: its nodes, meshes, accessors and buffers. */
export function findInParts(json: GltfJson): FindInPartsParts {
  const found: Unplaced[] = [];
  const say: Say = (severity, message, pointer, key) => {
    if (found.length < MOST) {
      found.push({ severity, message, pointer, ...(key ? { key } : {}) });
    }
  };
  const count = (name: keyof GltfJson): number => list(json[name]).length;
  /* an index of a collection: there where it is said, and within it */
  const refers = (value: unknown, to: keyof GltfJson, pointer: string, what: string, key?: string): boolean => {
    if (value === undefined) {
      return false;
    }
    if (!isIndex(value)) {
      say('error', `${what} is the number of one of the ${to}, counted from 0`, pointer, key);
      return false;
    }
    if (value >= count(to)) {
      say('error', `${what} names ${to} ${value}, and the model has ${count(to) || 'none'}`, pointer, key);
      return false;
    }
    return true;
  };
  /* the asset */
  const version = json.asset?.version;
  if (!isObject(json.asset)) {
    say('error', 'The model has no "asset", which says the version of glTF it is written in', '');
  } else if (typeof version !== 'string' || !/^2\.\d+$/.test(version)) {
    say(
      'error',
      `asset.version is "2.0", not ${JSON.stringify(version ?? null)}: only glTF 2.0 is read`,
      '/asset/version',
    );
  }
  for (const name of [
    'scenes',
    'nodes',
    'meshes',
    'materials',
    'textures',
    'images',
    'samplers',
    'accessors',
    'bufferViews',
    'buffers',
    'animations',
    'skins',
    'cameras',
  ] as const) {
    const value = json[name];
    if (value !== undefined && (!Array.isArray(value) || !value.length || !(value as Json[]).every(isObject))) {
      say('error', `${name} is a list of at least one object`, `/${name}`);
    }
  }
  refers(json.scene, 'scenes', '/scene', 'scene');
  /* extensions */
  const used = new Set(list(json.extensionsUsed).filter((one): one is string => typeof one === 'string'));
  list(json.extensionsRequired).forEach((name, index) => {
    if (typeof name !== 'string') {
      return;
    }
    if (!used.has(name)) {
      say('error', `extensionsRequired names ${name}, which extensionsUsed does not`, `/extensionsRequired/${index}`);
    }
    if (NEEDS_DECODER.has(name)) {
      say(
        'warning',
        `The model needs ${name}, which is not decoded here: what it compresses is not shown`,
        `/extensionsRequired/${index}`,
      );
    } else if (!SHOWN.has(name)) {
      say(
        'warning',
        `The model needs the extension ${name}, which this tool does not know: it may not show as meant`,
        `/extensionsRequired/${index}`,
      );
    }
  });
  const mentioned = new Map<string, string>();
  const mentions = (value: Json | undefined, pointer: string, depth: number): void => {
    if (depth > 6 || mentioned.size > 64) {
      return;
    }
    if (Array.isArray(value)) {
      value.slice(0, 2000).forEach((one, index) => {
        mentions(one, `${pointer}/${index}`, depth + 1);
      });
    } else if (isObject(value)) {
      if (isObject(value.extensions)) {
        for (const name of Object.keys(value.extensions)) {
          if (!mentioned.has(name)) {
            mentioned.set(name, `${pointer}/extensions/${name}`);
          }
        }
      }
      for (const [name, member] of Object.entries(value)) {
        if (name !== 'extras' && (Array.isArray(member) || isObject(member))) {
          mentions(member, `${pointer}/${name}`, depth + 1);
        }
      }
    }
  };
  mentions(json as Json, '', 0);
  for (const [name, pointer] of mentioned) {
    if (!used.has(name)) {
      say('warning', `The extension ${name} is used here, and extensionsUsed does not name it`, pointer);
    }
  }
  /* scenes and the tree of nodes */
  list(json.scenes).forEach((scene, at) => {
    const roots = isObject(scene) ? list(scene.nodes) : [];
    roots.forEach((root, index) => {
      refers(root, 'nodes', `/scenes/${at}/nodes/${index}`, 'A root of the scene', `scenes/${at}`);
    });
    if (new Set(roots).size !== roots.length) {
      say('error', 'A scene names a node twice', `/scenes/${at}/nodes`, `scenes/${at}`);
    }
  });
  const parent = new Map<number, number>();
  list(json.nodes).forEach((node, at) => {
    if (!isObject(node)) {
      return;
    }
    const pointer = `/nodes/${at}`;
    const key = `nodes/${at}`;
    list(node.children).forEach((child, index) => {
      if (refers(child, 'nodes', `${pointer}/children/${index}`, 'A child', key)) {
        if (child === at) {
          say('error', 'A node is its own child', `${pointer}/children/${index}`, key);
        } else if (parent.has(child as number)) {
          say(
            'error',
            `Node ${asText(child)} is the child of two nodes: a node has one parent`,
            `${pointer}/children/${index}`,
            key,
          );
        } else {
          parent.set(child as number, at);
        }
      }
    });
    refers(node.mesh, 'meshes', `${pointer}/mesh`, 'mesh', key);
    refers(node.camera, 'cameras', `${pointer}/camera`, 'camera', key);
    refers(node.skin, 'skins', `${pointer}/skin`, 'skin', key);
    if (node.skin !== undefined && node.mesh === undefined) {
      say('error', 'A node with a skin carries a mesh', `${pointer}/skin`, key);
    }
    if (node.matrix !== undefined) {
      if (!numbers(node.matrix, 16)) {
        say('error', 'matrix is sixteen numbers', `${pointer}/matrix`, key);
      }
      if (node.translation !== undefined || node.rotation !== undefined || node.scale !== undefined) {
        say('error', 'A node says a matrix, or translation, rotation and scale, never both', `${pointer}/matrix`, key);
      }
    }
    if (node.translation !== undefined && !numbers(node.translation, 3)) {
      say('error', 'translation is three numbers', `${pointer}/translation`, key);
    }
    if (node.scale !== undefined && !numbers(node.scale, 3)) {
      say('error', 'scale is three numbers', `${pointer}/scale`, key);
    }
    if (node.rotation !== undefined) {
      if (!numbers(node.rotation, 4)) {
        say('error', 'rotation is a quaternion: four numbers', `${pointer}/rotation`, key);
      } else if (Math.abs(Math.hypot(...(node.rotation as number[])) - 1) > 0.005) {
        say('warning', 'rotation is a quaternion of length 1, and this one is not', `${pointer}/rotation`, key);
      }
    }
  });
  /* a child that leads back to a node above it */
  for (const [child] of parent) {
    const seen = new Set<number>([child]);
    for (let above = parent.get(child); above !== undefined; above = parent.get(above)) {
      if (seen.has(above)) {
        say(
          'error',
          `The nodes make a circle through node ${above}: the nodes of a model are a tree`,
          `/nodes/${above}/children`,
          `nodes/${above}`,
        );
        break;
      }
      seen.add(above);
    }
    if (found.length >= MOST) {
      break;
    }
  }
  list(json.scenes).forEach((scene, at) => {
    for (const root of isObject(scene) ? list(scene.nodes) : []) {
      if (parent.has(root as number)) {
        say(
          'error',
          `Node ${asText(root)} is a root of the scene and the child of a node`,
          `/scenes/${at}/nodes`,
          `scenes/${at}`,
        );
      }
    }
  });
  /* meshes */
  list(json.meshes).forEach((mesh, at) => {
    const pointer = `/meshes/${at}`;
    const key = `meshes/${at}`;
    const primitives = isObject(mesh) ? list(mesh.primitives) : [];
    if (!primitives.length) {
      say('error', 'A mesh has one primitive at least', `${pointer}/primitives`, key);
    }
    primitives.forEach((primitive, index) => {
      const here = `${pointer}/primitives/${index}`;
      if (!isObject(primitive)) {
        return;
      }
      const attributes = isObject(primitive.attributes) ? primitive.attributes : {};
      if (!Object.keys(attributes).length) {
        say('error', 'A primitive says its attributes', `${here}/attributes`, key);
      } else if (attributes.POSITION === undefined && !isObject(primitive.extensions)) {
        say('warning', 'A primitive without POSITION is not drawn', `${here}/attributes`, key);
      }
      const counts = new Set<number>();
      for (const [name, accessor] of Object.entries(attributes)) {
        if (refers(accessor, 'accessors', `${here}/attributes/${name}`, name, key)) {
          const said = json.accessors?.[accessor as number]?.count;
          if (isNumber(said)) {
            counts.add(said);
          }
        }
      }
      if (counts.size > 1) {
        say('error', 'The attributes of a primitive all have as many entries', `${here}/attributes`, key);
      }
      refers(primitive.indices, 'accessors', `${here}/indices`, 'indices', key);
      refers(primitive.material, 'materials', `${here}/material`, 'material', key);
      if (primitive.mode !== undefined && !(isIndex(primitive.mode) && primitive.mode <= 6)) {
        say('error', 'mode is a number from 0 to 6', `${here}/mode`, key);
      }
    });
  });
  return { say, refers, used, found };
}
