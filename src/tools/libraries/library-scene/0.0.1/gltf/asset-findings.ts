/* What is wrong with a glTF model: what it refers to and is not there, and what is out of bounds. */
import { type GltfJson, type Json, isObject } from './read';
import { MOST, NEEDS_DECODER, SHOWN, type Say, type Unplaced, isIndex, isNumber, list, numbers } from './places-of';
import { asText } from '../../../../../core/platform/texts/as-text';
import { bytesOfComponent, componentsOf } from './placed-of';

/** What is wrong in the JSON of an asset. glb says that it is of a .glb file, whose first buffer names no file. */
export function assetFindings(json: GltfJson, glb: boolean, binLength?: number): Unplaced[] {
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

  /* materials, textures, images */
  const texture = (value: Json | undefined, pointer: string, key: string): void => {
    if (value !== undefined) {
      if (!isObject(value) || value.index === undefined) {
        say('error', 'A texture of a material says its index', pointer, key);
      } else {
        refers(value.index, 'textures', `${pointer}/index`, 'The texture', key);
      }
    }
  };
  const shareOf = (value: Json | undefined, pointer: string, name: string, key: string): void => {
    if (value !== undefined && !(isNumber(value) && value >= 0 && value <= 1)) {
      say('error', `${name} is a number from 0 to 1`, pointer, key);
    }
  };
  list(json.materials).forEach((material, at) => {
    if (!isObject(material)) {
      return;
    }
    const pointer = `/materials/${at}`;
    const key = `materials/${at}`;
    const pbr = isObject(material.pbrMetallicRoughness) ? material.pbrMetallicRoughness : {};
    const base = pbr.baseColorFactor;
    if (base !== undefined && !(numbers(base, 4) && (base as number[]).every(one => one >= 0 && one <= 1))) {
      say(
        'error',
        'baseColorFactor is four numbers from 0 to 1',
        `${pointer}/pbrMetallicRoughness/baseColorFactor`,
        key,
      );
    }
    shareOf(pbr.metallicFactor, `${pointer}/pbrMetallicRoughness/metallicFactor`, 'metallicFactor', key);
    shareOf(pbr.roughnessFactor, `${pointer}/pbrMetallicRoughness/roughnessFactor`, 'roughnessFactor', key);
    texture(pbr.baseColorTexture, `${pointer}/pbrMetallicRoughness/baseColorTexture`, key);
    texture(pbr.metallicRoughnessTexture, `${pointer}/pbrMetallicRoughness/metallicRoughnessTexture`, key);
    texture(material.normalTexture, `${pointer}/normalTexture`, key);
    texture(material.occlusionTexture, `${pointer}/occlusionTexture`, key);
    texture(material.emissiveTexture, `${pointer}/emissiveTexture`, key);
    if (material.emissiveFactor !== undefined && !numbers(material.emissiveFactor, 3)) {
      say('error', 'emissiveFactor is three numbers', `${pointer}/emissiveFactor`, key);
    }
    if (material.alphaMode !== undefined && !['OPAQUE', 'MASK', 'BLEND'].includes(material.alphaMode as string)) {
      say('error', 'alphaMode is OPAQUE, MASK or BLEND', `${pointer}/alphaMode`, key);
    }
    if (material.alphaCutoff !== undefined && material.alphaMode !== 'MASK') {
      say('warning', 'alphaCutoff does nothing unless alphaMode is MASK', `${pointer}/alphaCutoff`, key);
    }
  });
  list(json.textures).forEach((one, at) => {
    if (isObject(one)) {
      refers(one.source, 'images', `/textures/${at}/source`, 'source', `textures/${at}`);
      refers(one.sampler, 'samplers', `/textures/${at}/sampler`, 'sampler', `textures/${at}`);
      if (one.source === undefined && !isObject(one.extensions)) {
        say('warning', 'A texture without a source shows nothing', `/textures/${at}`, `textures/${at}`);
      }
    }
  });
  list(json.images).forEach((image, at) => {
    if (!isObject(image)) {
      return;
    }
    const pointer = `/images/${at}`;
    const key = `images/${at}`;
    if ((image.uri === undefined) === (image.bufferView === undefined)) {
      say('error', 'An image says a uri or a bufferView, one of them', pointer, key);
    }
    refers(image.bufferView, 'bufferViews', `${pointer}/bufferView`, 'bufferView', key);
    if (image.bufferView !== undefined && typeof image.mimeType !== 'string') {
      say('error', 'An image in a bufferView says its mimeType', pointer, key);
    }
  });

  /* accessors, bufferViews, buffers */
  list(json.buffers).forEach((buffer, at) => {
    if (!isObject(buffer)) {
      return;
    }
    const pointer = `/buffers/${at}`;
    if (!(isIndex(buffer.byteLength) && buffer.byteLength > 0)) {
      say('error', 'A buffer says how many bytes long it is, 1 at least', `${pointer}/byteLength`);
    }
    if (buffer.uri === undefined) {
      if (!glb || at > 0) {
        say(
          'error',
          glb
            ? 'Only the first buffer of a GLB file is in the file itself'
            : 'A buffer of a .gltf file names its file (uri)',
          pointer,
        );
      } else if (binLength !== undefined && isIndex(buffer.byteLength) && buffer.byteLength > binLength) {
        say(
          'error',
          `The buffer says ${buffer.byteLength} bytes, and the file holds ${binLength}`,
          `${pointer}/byteLength`,
        );
      }
    }
  });
  list(json.bufferViews).forEach((view, at) => {
    if (!isObject(view)) {
      return;
    }
    const pointer = `/bufferViews/${at}`;
    if (view.buffer === undefined) {
      say('error', 'A bufferView says its buffer', pointer);
    }
    if (!(isIndex(view.byteLength) && view.byteLength > 0)) {
      say('error', 'A bufferView says how many bytes long it is, 1 at least', `${pointer}/byteLength`);
    }
    if (refers(view.buffer, 'buffers', `${pointer}/buffer`, 'buffer')) {
      const length = json.buffers?.[view.buffer as number]?.byteLength;
      const end = (isIndex(view.byteOffset) ? view.byteOffset : 0) + (isIndex(view.byteLength) ? view.byteLength : 0);
      if (isIndex(length) && end > length) {
        say('error', `The bufferView ends at byte ${end}, and its buffer has ${length}`, pointer);
      }
    }
    if (
      view.byteStride !== undefined &&
      !(isIndex(view.byteStride) && view.byteStride >= 4 && view.byteStride <= 252 && view.byteStride % 4 === 0)
    ) {
      say('error', 'byteStride is a multiple of 4 from 4 to 252', `${pointer}/byteStride`);
    }
  });
  list(json.accessors).forEach((accessor, at) => {
    if (!isObject(accessor)) {
      return;
    }
    const pointer = `/accessors/${at}`;
    const components = componentsOf(accessor.type as string | undefined);
    const bytes = bytesOfComponent(accessor.componentType as number | undefined);
    if (!components) {
      say('error', 'type is SCALAR, VEC2, VEC3, VEC4, MAT2, MAT3 or MAT4', `${pointer}/type`);
    }
    if (!bytes) {
      say('error', 'componentType is 5120, 5121, 5122, 5123, 5125 or 5126', `${pointer}/componentType`);
    }
    if (!(isIndex(accessor.count) && accessor.count > 0)) {
      say('error', 'count is 1 at least', `${pointer}/count`);
    }
    for (const bound of ['min', 'max'] as const) {
      if (accessor[bound] !== undefined && components && !numbers(accessor[bound], components)) {
        say('error', `${bound} has as many numbers as the type has: ${components}`, `${pointer}/${bound}`);
      }
    }
    if (refers(accessor.bufferView, 'bufferViews', `${pointer}/bufferView`, 'bufferView') && components && bytes) {
      const view = json.bufferViews?.[accessor.bufferView as number];
      const offset = isIndex(accessor.byteOffset) ? accessor.byteOffset : 0;
      const each = components * bytes;
      const stride = isIndex(view?.byteStride) ? view.byteStride : each;
      const needs = offset + (isIndex(accessor.count) && accessor.count > 0 ? stride * (accessor.count - 1) + each : 0);
      if (isIndex(view?.byteLength) && needs > view.byteLength) {
        say('error', `The accessor reads ${needs} bytes of its bufferView, which has ${view.byteLength}`, pointer);
      }
      if (offset % bytes) {
        say('error', `byteOffset is a multiple of ${bytes} for this componentType`, `${pointer}/byteOffset`);
      }
    }
  });

  /* animations, skins, cameras */
  list(json.animations).forEach((animation, at) => {
    if (!isObject(animation)) {
      return;
    }
    const pointer = `/animations/${at}`;
    const key = `animations/${at}`;
    const samplers = list(animation.samplers);
    const channels = list(animation.channels);
    if (!channels.length || !samplers.length) {
      say('error', 'An animation has one channel and one sampler at least', pointer, key);
    }
    const targets = new Set<string>();
    channels.forEach((channel, index) => {
      const here = `${pointer}/channels/${index}`;
      if (!isObject(channel)) {
        return;
      }
      if (!isIndex(channel.sampler) || channel.sampler >= samplers.length) {
        say(
          'error',
          `The channel names sampler ${asText(channel.sampler)}, and the animation has ${samplers.length}`,
          `${here}/sampler`,
          key,
        );
      }
      const target = isObject(channel.target) ? channel.target : {};
      refers(target.node, 'nodes', `${here}/target/node`, 'The node of the channel', key);
      if (!['translation', 'rotation', 'scale', 'weights', 'pointer'].includes(target.path as string)) {
        say('error', 'path is translation, rotation, scale or weights', `${here}/target/path`, key);
      }
      if (target.path === 'pointer' && !used.has('KHR_animation_pointer')) {
        say(
          'error',
          'A channel with the path "pointer" needs the extension KHR_animation_pointer',
          `${here}/target/path`,
          key,
        );
      }
      const what = `${asText(target.node)}|${asText(target.path)}`;
      if (target.path !== 'pointer' && targets.has(what)) {
        say('error', 'Two channels of an animation move the same thing of the same node', here, key);
      }
      targets.add(what);
    });
    samplers.forEach((sampler, index) => {
      const here = `${pointer}/samplers/${index}`;
      if (!isObject(sampler)) {
        return;
      }
      if (sampler.input === undefined || sampler.output === undefined) {
        say('error', 'A sampler says its input and its output', here, key);
      }
      refers(sampler.input, 'accessors', `${here}/input`, 'input', key);
      refers(sampler.output, 'accessors', `${here}/output`, 'output', key);
      if (
        sampler.interpolation !== undefined &&
        !['LINEAR', 'STEP', 'CUBICSPLINE'].includes(sampler.interpolation as string)
      ) {
        say('error', 'interpolation is LINEAR, STEP or CUBICSPLINE', `${here}/interpolation`, key);
      }
    });
  });
  list(json.skins).forEach((skin, at) => {
    if (!isObject(skin)) {
      return;
    }
    const pointer = `/skins/${at}`;
    const joints = list(skin.joints);
    if (!joints.length) {
      say('error', 'A skin has one joint at least', `${pointer}/joints`, `skins/${at}`);
    }
    joints.forEach((joint, index) => {
      refers(joint, 'nodes', `${pointer}/joints/${index}`, 'A joint', `skins/${at}`);
    });
    refers(skin.skeleton, 'nodes', `${pointer}/skeleton`, 'skeleton', `skins/${at}`);
    refers(
      skin.inverseBindMatrices,
      'accessors',
      `${pointer}/inverseBindMatrices`,
      'inverseBindMatrices',
      `skins/${at}`,
    );
  });
  list(json.cameras).forEach((camera, at) => {
    if (!isObject(camera)) {
      return;
    }
    const pointer = `/cameras/${at}`;
    const key = `cameras/${at}`;
    if (camera.type !== 'perspective' && camera.type !== 'orthographic') {
      say('error', 'The type of a camera is perspective or orthographic', `${pointer}/type`, key);
    } else if (!isObject(camera[camera.type])) {
      say('error', `A ${camera.type} camera says its "${camera.type}"`, pointer, key);
    } else if (camera.type === 'perspective') {
      const { yfov, znear } = camera.perspective as Record<string, Json>;
      if (!(isNumber(yfov) && yfov > 0) || !(isNumber(znear) && znear > 0)) {
        say('error', 'A perspective camera says yfov and znear, both above 0', `${pointer}/perspective`, key);
      }
    }
  });
  return found;
}
