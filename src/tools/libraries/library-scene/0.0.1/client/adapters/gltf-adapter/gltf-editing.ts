/* A glTF model as the tools for scenes show and edit one. */
import { type Adapter, shown } from '../adapter';
import { type GltfRead, MODEL, changed, listed, nodeRows, read } from '../gltf-adapter';
import { glbOf, keyOf, nameOf, outlineOf } from '../../../gltf/read';
import { placeNode, removeNodes } from '../../../gltf/nodes';
import { nodesAmong, removeAnimation } from '../../../gltf/edit';
import { countsOf, durationOf, imageSource } from '../../../gltf/placed-of';
import { base64Of } from '../../../../../../../core/platform/texts/base64';
import { placesOf } from '../../../gltf/places-of';
import { assetFindings } from '../../../gltf/asset-findings';
import { followModel } from '../../follow';
import { modelOf } from '../../gltf-stage';
import { makeGltfEdits } from './gltf-editing/gltf-edits';
import { makeGltfSheet } from './gltf-editing/gltf-sheet';
import { makeGltfMenu } from './gltf-editing/gltf-menu';

/** A glTF asset as the page of the scene tools shows it: of a .gltf file, or of a .glb file whose document is base64. */
export function gltfAdapter(glb: boolean): Adapter<GltfRead> {
  const gltfEdits = makeGltfEdits(glb);
  const { sheet } = makeGltfSheet(glb, gltfEdits);
  const { add, menu } = makeGltfMenu(glb, gltfEdits);
  return {
    word: 'model',
    empty: () => {
      const start =
        '{\n  "asset": { "version": "2.0" },\n  "scene": 0,\n  "scenes": [{ "name": "Scene", "nodes": [] }],\n  "nodes": []\n}\n';
      return glb ? base64Of(glbOf(JSON.stringify(JSON.parse(start)))) : start;
    },
    follow: followModel(glb),
    read: text => read(glb, text),
    unreadable: parsed => (parsed.json ? undefined : (parsed.failed ?? 'The file cannot be read')),
    sections: parsed => {
      const json = parsed.json;
      if (!json) {
        return [];
      }
      return [
        {
          id: 'scene',
          label: 'Scene',
          rows: [
            { key: MODEL, name: 'Model', icon: 'cube', note: glb ? 'the GLB file' : 'the glTF file', depth: 0 },
            ...nodeRows(outlineOf(json), 1, []),
          ],
          none: 'The model is empty.',
        },
        {
          id: 'meshes',
          label: 'Meshes',
          rows: listed(json, 'meshes', index => `${countsOf(json, json.meshes?.[index]).triangles} triangles`),
          none: 'The model has no meshes.',
        },
        {
          id: 'materials',
          label: 'Materials',
          rows: listed(json, 'materials', () => 'material'),
          none: 'The model has no materials.',
        },
        {
          id: 'textures',
          label: 'Textures',
          rows: listed(json, 'images', index => imageSource(json.images?.[index])),
          none: 'The model has no pictures.',
        },
        {
          id: 'animations',
          label: 'Animations',
          rows: listed(json, 'animations', index => `${shown(durationOf(json, json.animations?.[index]))} s`),
          none: 'The model has no animations.',
        },
      ];
    },
    findings: parsed => {
      if (!parsed.json) {
        return [{ severity: 'error', message: parsed.failed ?? 'The file cannot be read' }];
      }
      const places = glb ? null : placesOf(parsed.said);
      const lineOf = (pointer: string): number | undefined => {
        const at = places?.get(pointer);
        return at === undefined ? undefined : parsed.said.slice(0, at).split('\n').length;
      };
      return assetFindings(parsed.json, glb, parsed.bin?.length).map(one => {
        const line = lineOf(one.pointer);
        return {
          severity: one.severity,
          message: one.message,
          ...(line === undefined ? {} : { line }),
          ...(one.key ? { key: one.key } : {}),
        };
      });
    },
    build: async (kit, parsed, files) => {
      const model = await modelOf(kit, parsed.bytes, files);
      let playing = '';
      return {
        root: model.scene,
        zUp: false,
        scale: 1,
        cameras: model.cameras,
        ...(model.clips.size
          ? {
              playing: {
                clips: [...model.clips].map(([id, clip]) => ({
                  id,
                  label: clip.name || nameOf(model.json, id),
                  seconds: clip.duration,
                })),
                at: (id: string, seconds: number) => {
                  const clip = model.clips.get(id);
                  if (!clip) {
                    return;
                  }
                  if (playing !== id) {
                    model.mixer.stopAllAction();
                    model.mixer.clipAction(clip).play();
                    playing = id;
                  }
                  model.mixer.setTime(Math.min(seconds, Math.max(0, clip.duration - 1e-4)));
                },
              },
            }
          : {}),
        missed: () => model.missed.map(one => `"${one}" could not be read`),
        loaded: Promise.resolve(),
      };
    },
    places: (parsed, key) => key.startsWith('nodes/') && !!parsed.json,
    placed: (text, key, at) =>
      changed(glb, text, json =>
        placeNode(json, key, { translation: at.position, rotation: at.rotation, scale: at.scale }),
      ).text,
    all: parsed => (parsed.json?.nodes ?? []).map((_one, index) => keyOf('nodes', index)),
    remove: (text, keys) => {
      const nodes = nodesAmong(keys);
      const animations = keys.filter(key => key.startsWith('animations/'));
      if (!nodes.length && !animations.length) {
        return text;
      }
      return changed(glb, text, json => {
        /* the last animation first, so that the places of the others stay what the keys say */
        for (const key of [...animations].sort((a, b) => Number(b.split('/')[1]) - Number(a.split('/')[1]))) {
          removeAnimation(json, key);
        }
        return nodes.length ? removeNodes(json, nodes) : [];
      }).text;
    },
    sheet,
    offers: [
      {
        title: 'Model',
        entries: [
          { id: 'node', label: 'Node', icon: 'shape-box', colour: 'blue' },
          { id: 'material', label: 'Material', icon: 'palette', colour: 'red' },
        ],
      },
    ],
    add,
    menu,
    summary: parsed => {
      const json = parsed.json;
      return json
        ? `${json.nodes?.length ?? 0} nodes, ${json.meshes?.length ?? 0} meshes, ${json.materials?.length ?? 0} materials`
        : '';
    },
  };
}
