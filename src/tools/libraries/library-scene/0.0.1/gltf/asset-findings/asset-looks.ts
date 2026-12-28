/* What is wrong in the materials, textures, animations and skins of a glTF file. */
import { type GltfJson, type Json, isObject } from '../read';
import { isIndex, isNumber, list, numbers } from '../places-of';
import { bytesOfComponent, componentsOf } from '../placed-of';
import { asText } from '../../../../../../core/platform/texts/as-text';
import type { FindInPartsParts } from './asset-parts';

/** What is wrong in the materials, textures, animations and skins of a glTF file. */
export function findInLooks(
  json: GltfJson,
  glb: boolean,
  binLength: number | undefined,
  { say, refers, used }: FindInPartsParts,
): void {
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
}
