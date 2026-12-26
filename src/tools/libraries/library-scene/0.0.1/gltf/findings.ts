/* What is wrong in a glTF asset, held to the glTF 2.0 specification of Khronos as far as its JSON says: what it must
   have, the shape and the bounds of what it has, every index that names something that is not there, a tree of nodes
   that is none, accessors that reach past their buffers, and the files it names beside it. Each finding says where it
   is by its place in the JSON (/nodes/3/mesh), and, of a .gltf file, by the line that place is written on. What only
   the bytes of a buffer say, as whether its indices are in range, is not read here. Nothing here knows a page. */
import { bytesOfComponent, componentsOf, glbParts, isObject, type GltfJson, type Json } from './read';
import { asText } from '../../../../../core/platform/as-text';

export interface GltfFinding {
  readonly severity: 'error' | 'warning';
  readonly message: string;
  /* where in the JSON it is: /nodes/3/mesh, or '' for the asset */
  readonly pointer: string;
  readonly line?: number;
  readonly column?: number;
  /* the key of what it is about, as nodes/3, where it is about one thing */
  readonly key?: string;
}
export interface GltfBeside {
  readonly has: (path: string) => Promise<boolean>;
}
const MOST = 100;
/* the extensions the viewport shows, and those it needs a decoder for that it has none of */
const SHOWN = new Set([
  'KHR_lights_punctual',
  'KHR_materials_anisotropy',
  'KHR_materials_clearcoat',
  'KHR_materials_dispersion',
  'KHR_materials_emissive_strength',
  'KHR_materials_ior',
  'KHR_materials_iridescence',
  'KHR_materials_sheen',
  'KHR_materials_specular',
  'KHR_materials_transmission',
  'KHR_materials_unlit',
  'KHR_materials_volume',
  'KHR_materials_bump',
  'KHR_mesh_quantization',
  'KHR_texture_transform',
  'KHR_animation_pointer',
  'EXT_texture_webp',
  'EXT_texture_avif',
  'EXT_mesh_gpu_instancing',
  /* kept and listed, and shown as what the file says without them */
  'KHR_materials_variants',
  'KHR_xmp_json_ld',
  'KHR_interactivity',
  'KHR_node_visibility',
  'KHR_node_selectability',
  'KHR_node_hoverability',
  'KHR_physics_rigid_bodies',
  'KHR_collision_shapes',
  'KHR_implicit_shapes',
]);
const NEEDS_DECODER = new Set(['KHR_draco_mesh_compression', 'EXT_meshopt_compression', 'KHR_texture_basisu']);

/* the place in a text each member and entry of its JSON is written at, by its pointer; null where it is no JSON */
export function placesOf(text: string): Map<string, number> | null {
  const places = new Map<string, number>();
  let at = 0;
  const blanks = (): void => {
    while (at < text.length && ' \t\r\n'.includes(text[at] ?? '')) {
      at++;
    }
  };
  const string = (): string => {
    const from = at;
    at++;
    while (at < text.length && text[at] !== '"') {
      at += text[at] === '\\' ? 2 : 1;
    }
    at++;
    try {
      return JSON.parse(text.slice(from, at)) as string;
    } catch {
      throw new Error('text');
    }
  };
  const value = (pointer: string): void => {
    blanks();
    if (places.size < 400_000) {
      places.set(pointer, at);
    }
    const char = text[at];
    if (char === '{') {
      at++;
      for (;;) {
        blanks();
        if (text[at] === '}') {
          at++;
          return;
        }
        if (text[at] !== '"') {
          throw new Error('member');
        }
        const name = string();
        blanks();
        if (text[at] !== ':') {
          throw new Error('colon');
        }
        at++;
        value(`${pointer}/${name}`);
        blanks();
        if (text[at] === ',') {
          at++;
        } else if (text[at] !== '}') {
          throw new Error('comma');
        }
      }
    } else if (char === '[') {
      at++;
      for (let index = 0; ; index++) {
        blanks();
        if (text[at] === ']') {
          at++;
          return;
        }
        value(`${pointer}/${index}`);
        blanks();
        if (text[at] === ',') {
          at++;
        } else if (text[at] !== ']') {
          throw new Error('comma');
        }
      }
    } else if (char === '"') {
      string();
    } else {
      const from = at;
      while (at < text.length && !',]} \t\r\n'.includes(text[at] ?? '')) {
        at++;
      }
      if (at === from) {
        throw new Error('value');
      }
    }
  };
  try {
    value('');
    return places;
  } catch {
    return null;
  }
}

type Say = (severity: 'error' | 'warning', message: string, pointer: string, key?: string) => void;
const isIndex = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0;
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const numbers = (value: unknown, count: number): boolean =>
  Array.isArray(value) && value.length === count && value.every(isNumber);
const list = (value: unknown): Json[] => (Array.isArray(value) ? value : []);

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

/* the files an asset names beside it: its buffers and the pictures of its images */
export function filesOf(json: GltfJson): Array<{ uri: string; pointer: string; key?: string }> {
  const files: Array<{ uri: string; pointer: string; key?: string }> = [];
  list(json.buffers).forEach((buffer, at) => {
    if (isObject(buffer) && typeof buffer.uri === 'string' && !buffer.uri.startsWith('data:')) {
      files.push({ uri: buffer.uri, pointer: `/buffers/${at}/uri` });
    }
  });
  list(json.images).forEach((image, at) => {
    if (isObject(image) && typeof image.uri === 'string' && !image.uri.startsWith('data:')) {
      files.push({ uri: image.uri, pointer: `/images/${at}/uri`, key: `images/${at}` });
    }
  });
  return files;
}
/** The path of a file an asset names, from the folder the asset is in; nothing where it leads elsewhere. */
export function besidePath(uri: string): string | undefined {
  if (/^[a-z][a-z0-9+.-]*:|^\/|^\\/i.test(uri)) {
    return undefined;
  }
  try {
    return decodeURIComponent(uri)
      .replace(/\\/g, '/')
      .replace(/^(\.\/)+/, '');
  } catch {
    return uri;
  }
}

const withLines = (text: string, found: ReadonlyArray<Omit<GltfFinding, 'line' | 'column'>>): GltfFinding[] => {
  const places = placesOf(text);
  if (!places) {
    return [...found];
  }
  const starts = [0];
  for (let index = text.indexOf('\n'); index >= 0; index = text.indexOf('\n', index + 1)) {
    starts.push(index + 1);
  }
  const lineOf = (offset: number): { line: number; column: number } => {
    let low = 0;
    let high = starts.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if ((starts[middle] ?? 0) <= offset) {
        low = middle;
      } else {
        high = middle - 1;
      }
    }
    return { line: low + 1, column: offset - (starts[low] ?? 0) + 1 };
  };
  return found.map(finding => {
    /* the place itself, else the nearest thing above it that is written */
    for (let pointer = finding.pointer; ; pointer = pointer.slice(0, pointer.lastIndexOf('/'))) {
      const at = places.get(pointer);
      if (at !== undefined) {
        return { ...finding, ...lineOf(at) };
      }
      if (!pointer) {
        return finding;
      }
    }
  });
};

async function fileFindings(json: GltfJson, beside: GltfBeside | undefined): Promise<Unplaced[]> {
  const found: Unplaced[] = [];
  for (const { uri, pointer, key } of filesOf(json)) {
    const path = besidePath(uri);
    if (path === undefined) {
      found.push({
        severity: 'warning',
        message: `"${uri}" is outside the project, and is not read here`,
        pointer,
        ...(key ? { key } : {}),
      });
    } else if (path.split('/').includes('..')) {
      found.push({
        severity: 'warning',
        message: `"${uri}" is above the folder of the model, which a glTF file should not reach`,
        pointer,
        ...(key ? { key } : {}),
      });
    } else if (beside && !(await beside.has(path))) {
      found.push({ severity: 'error', message: `The file "${uri}" is not there`, pointer, ...(key ? { key } : {}) });
    }
  }
  return found;
}

type Unplaced = Omit<GltfFinding, 'line' | 'column'>;
/* what a browser or Node says of a text that is no JSON, without where in the text, which is said beside it */
function plainly(said: string): string {
  const at = said.search(/ in JSON at position | \(line \d/);
  return at < 0 ? said : said.slice(0, at);
}

/** Everything that is wrong in a .gltf file, by its text. */
export async function gltfFindings(text: string, beside?: GltfBeside): Promise<GltfFinding[]> {
  if (!text.trim()) {
    return [];
  }
  let json: GltfJson;
  try {
    const read = JSON.parse(text) as Json;
    if (!isObject(read)) {
      return [{ severity: 'error', message: 'A glTF file is a JSON object', pointer: '', line: 1, column: 1 }];
    }
    json = read as GltfJson;
  } catch (error) {
    const said = error instanceof Error ? error.message : String(error);
    const line = /line (\d+) column (\d+)/.exec(said);
    const position = /position (\d+)/.exec(said);
    const before = position ? text.slice(0, Number(position[1])) : '';
    return [
      {
        severity: 'error',
        message: `The file is no JSON: ${plainly(said)}`,
        pointer: '',
        line: line ? Number(line[1]) : before.split('\n').length,
        column: line ? Number(line[2]) : before.length - before.lastIndexOf('\n'),
      },
    ];
  }
  return withLines(text, [...assetFindings(json, false), ...(await fileFindings(json, beside))]);
}
/** Everything that is wrong in a .glb file, by its bytes. */
export async function glbFindings(bytes: Uint8Array, beside?: GltfBeside): Promise<GltfFinding[]> {
  if (!bytes.length) {
    return [];
  }
  try {
    const { json: text, bin } = glbParts(bytes);
    const json = JSON.parse(text) as GltfJson;
    if (!isObject(json)) {
      return [{ severity: 'error', message: 'The JSON of a GLB file is an object', pointer: '' }];
    }
    return [...assetFindings(json, true, bin?.length ?? 0), ...(await fileFindings(json, beside))];
  } catch (error) {
    return [{ severity: 'error', message: error instanceof Error ? error.message : String(error), pointer: '' }];
  }
}
