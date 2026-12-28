/* A USD scene as the page of the scene tools shows it (adapter.ts): the prims of the layer as the outline, by their
   paths, the stage that draws them (usd-stage.ts), and every change as a splice of the text of the layer (usd/edit.ts),
   so that what a person wrote around it stays as it was written. '/' is the key of the layer itself. */
import type { UsdLayer, UsdPrim } from '../../usd/read';
import { type Adapter, type Working, why } from './adapter';
import { KEYS, type MenuEntry } from '../../../../../../core/client/portal/tool/kit';
import {
  FILE,
  PHYSICS,
  STAGE,
  STAGE_TIME,
  TRIED_SECONDS,
  add,
  codeOf,
  edit,
  editPrim,
  flat,
  hidden,
  moves,
  physical,
  physicalOf,
  sameCode,
  tree,
} from './usd-adapter/usd-rows';
import { setProperty } from '../../usd/materials';
import { duplicatePrim, removePrims, textSaid } from '../../usd/prims';
import { eachEdited, keyEntries, keyable, sheet } from './usd-adapter/sheet';
import { followPrims } from '../follow';
import { eachPrim, readUsd } from '../../usd/read-usd';
import { filesNamed, layerFindings, lineFinder } from '../../usd/findings';
import { stageOf } from '../usd-stage';
import { tryOut } from '../physics';
import { timingOf, transformOf } from '../../usd/xform';
import { keyPlace, placePrim, unkeyPlace } from '../../usd/edit';

function menu(_text: string, layer: UsdLayer, keys: readonly string[], working: Working): MenuEntry[] {
  const prims = keys.map(key => layer.byPath.get(key)).filter((one): one is UsdPrim => !!one);
  const first = prims[0];
  const adds = (label: string, entry: string, icon: string): MenuEntry => ({
    label,
    icon,
    disabled: working.locked,
    action: () => {
      let made: readonly string[] = [];
      void working
        .change(
          box => {
            const added = add(box.text, entry, keys);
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
  const entries: MenuEntry[] = [
    {
      label: 'Add',
      icon: 'plus',
      submenu: [
        adds('Group', 'Xform', 'shape-box'),
        adds('Cube', 'Cube', 'cube'),
        adds('Sphere', 'Sphere', 'cube'),
        adds('Cylinder', 'Cylinder', 'cube'),
        '-',
        adds('Camera', 'Camera', 'eye'),
        adds('Sun', 'DistantLight', 'sparkle'),
        adds('Lamp', 'SphereLight', 'sparkle'),
        adds('Material', 'Material', 'palette'),
      ],
    },
  ];
  if (first) {
    entries.push(
      '-',
      {
        label: 'Look at It',
        icon: 'target',
        action: () => {
          working.frame(keys);
        },
      },
      ...(first.type === 'Camera'
        ? [
            {
              label: 'Look Through This Camera',
              icon: 'eye',
              action: () => {
                working.through(first.path);
              },
            } satisfies MenuEntry,
          ]
        : []),
      {
        label: hidden(first) ? 'Show' : 'Hide',
        icon: 'eye',
        disabled: working.locked || first.inVariant,
        action: () => {
          editPrim(working, first, (now, path) =>
            setProperty(now, path, { type: 'token', name: 'visibility' }, hidden(first) ? null : textSaid('invisible')),
          );
        },
      },
      ...keyEntries(layer, prims, working),
      {
        label: 'Duplicate',
        icon: 'copy',
        disabled: working.locked || first.inVariant,
        action: () => {
          editPrim(working, first, duplicatePrim);
        },
      },
      {
        label: prims.length > 1 ? `Remove ${prims.length} Prims` : 'Remove',
        icon: 'x',
        shortcut: KEYS.remove,
        disabled: working.locked,
        action: () => {
          edit(working, (now, named) => removePrims(now, named.all(keys)), false);
        },
      },
    );
  }
  return entries;
}

export const usdAdapter: Adapter<UsdLayer> = {
  word: 'scene',
  empty: () =>
    '#usda 1.0\n(\n    defaultPrim = "World"\n    metersPerUnit = 1\n    upAxis = "Y"\n)\n\ndef Xform "World"\n{\n}\n',
  follow: followPrims,
  read: readUsd,
  unreadable: layer =>
    layer.prims.length === 0 && layer.findings.some(one => one.severity === 'error')
      ? (layer.findings.find(one => one.severity === 'error')?.message ?? 'The file cannot be read')
      : undefined,
  sections: layer => {
    const files = [...new Set(filesNamed(layer).map(one => one.asset))];
    return [
      {
        id: 'scene',
        label: 'Scene',
        rows: [{ key: STAGE, name: 'Stage', icon: 'globe', note: 'the layer', depth: 0 }, ...tree(layer.prims, 1, [])],
        none: 'The scene is empty. Add a prim from the Toolbox.',
      },
      {
        id: 'materials',
        label: 'Materials',
        rows: flat(layer, prim => prim.type === 'Material'),
        none: 'The scene has no materials of its own.',
      },
      {
        id: 'animations',
        label: 'Animations',
        rows: flat(layer, moves),
        none: 'Nothing of the scene moves over time.',
      },
      {
        id: 'physics',
        label: 'Physics',
        rows: flat(layer, physical),
        none: 'Nothing of the scene is a rigid body, a collider or a joint.',
      },
      {
        id: 'files',
        label: 'Files',
        rows: files.map(asset => ({
          key: FILE + asset,
          name: asset.slice(asset.lastIndexOf('/') + 1),
          icon: 'globe',
          note: asset,
          depth: 0,
        })),
        none: 'The scene refers to no other file.',
      },
    ];
  },
  findings: layer => {
    const all = [
      ...layer.findings,
      ...(layer.findings.some(one => one.severity === 'error') ? [] : layerFindings(layer)),
    ];
    return all.map(one => ({
      severity: one.severity,
      message: one.message,
      line: one.line,
      ...(one.prim ? { key: one.prim } : {}),
    }));
  },
  build: (kit, layer, files, redraw) => {
    const stage = stageOf(kit, layer, files, redraw);
    const seconds = stage.moves ? (stage.end - stage.start) / (stage.perSecond || 24) : 0;
    const step = 1 / (stage.perSecond || 24);
    const physical = physicalOf(layer, stage.root, stage.metersPerUnit, stage.zUp);
    const tried = physical ? tryOut(kit, physical, redraw) : undefined;
    const clips = [
      ...(stage.moves ? [{ id: STAGE_TIME, label: 'Stage time', seconds, step }] : []),
      ...(tried ? [{ id: PHYSICS, label: 'Physics, tried out', seconds: TRIED_SECONDS }] : []),
    ];
    return Promise.resolve({
      root: stage.root,
      zUp: stage.zUp,
      scale: stage.metersPerUnit,
      cameras: stage.cameras,
      ...(clips.length
        ? {
            playing: {
              clips,
              at: (clip: string, at: number) => {
                if (clip === PHYSICS) {
                  tried?.at(at);
                } else {
                  tried?.rest();
                  stage.at(stage.start + at * (stage.perSecond || 24));
                }
              },
              said: (clip: string, at: number) =>
                clip === PHYSICS
                  ? `${(Math.round(at * 10) / 10).toFixed(1)} s after it is let go`
                  : `Time code ${Math.round((stage.start + at * (stage.perSecond || 24)) * 10) / 10}`,
            },
          }
        : {}),
      missed: () => stage.missed,
      loaded: stage.loaded,
      ...(tried ? { gone: tried.rest } : {}),
    });
  },
  places: (layer, key) => {
    const prim = layer.byPath.get(key);
    if (!prim || prim.inVariant || layer.findings.some(one => one.severity === 'error')) {
      return false;
    }
    return !!transformOf(prim).simple;
  },
  placed: (text, key, at, moment) => {
    const layer = readUsd(text);
    const prim = layer.byPath.get(key);
    const moves = !!prim && transformOf(prim).times.length > 0;
    return placePrim(
      text,
      key,
      { translate: at.position, rotate: at.rotation, scale: at.scale },
      moves ? codeOf(layer, moment) : undefined,
    ).text;
  },
  keys: {
    at: (layer, keys, moment) => {
      const { start, perSecond } = timingOf(layer);
      const times = new Set<number>();
      for (const key of keys) {
        const prim = layer.byPath.get(key);
        for (const time of prim ? transformOf(prim).times : []) {
          times.add(Math.round(((time - start) / perSecond) * 1e6) / 1e6);
        }
      }
      return moment.clip === STAGE_TIME || !moment.clip ? [...times].filter(at => at >= 0).sort((a, b) => a - b) : [];
    },
    takes: (layer, keys, moment) =>
      moment.clip !== PHYSICS &&
      !layer.findings.some(one => one.severity === 'error') &&
      keys.some(key => {
        const prim = layer.byPath.get(key);
        return !!prim && keyable(prim);
      }),
    set: (text, keys, moment) => {
      const layer = readUsd(text);
      const code = codeOf(layer, moment);
      const paths = keys.filter(key => {
        const prim = layer.byPath.get(key);
        return !!prim && keyable(prim);
      });
      return eachEdited(text, paths, (now, path) => keyPlace(now, path, code)).text;
    },
    remove: (text, keys, moment) => {
      const layer = readUsd(text);
      const code = codeOf(layer, moment);
      const paths = keys.filter(key => {
        const prim = layer.byPath.get(key);
        return !!prim && transformOf(prim).times.some(at => sameCode(at, code));
      });
      return eachEdited(text, paths, (now, path) => unkeyPlace(now, path, code)).text;
    },
  },
  all: layer => eachPrim(layer).map(prim => prim.path),
  remove: (text, keys) => {
    const paths = keys.filter(key => key.startsWith('/') && key !== STAGE);
    return paths.length ? removePrims(text, paths).text : text;
  },
  sheet,
  offers: [
    {
      title: 'Structure',
      entries: [
        { id: 'Xform', label: 'Group', icon: 'shape-box', colour: 'blue' },
        { id: 'Scope', label: 'Scope', icon: 'shape-oval', colour: 'blue' },
      ],
    },
    {
      title: 'Shapes',
      entries: ['Cube', 'Sphere', 'Cylinder', 'Cone', 'Capsule'].map(id => ({
        id,
        label: id,
        icon: 'cube',
        colour: 'green',
      })),
    },
    {
      title: 'Cameras and lights',
      entries: [
        { id: 'Camera', label: 'Camera', icon: 'eye', colour: 'purple' },
        { id: 'DistantLight', label: 'Sun', icon: 'sparkle', colour: 'amber' },
        { id: 'SphereLight', label: 'Lamp', icon: 'sparkle', colour: 'amber' },
        { id: 'DomeLight', label: 'Sky', icon: 'sparkle', colour: 'amber' },
      ],
    },
    {
      title: 'Looks and physics',
      entries: [
        { id: 'Material', label: 'Material', icon: 'palette', colour: 'red' },
        { id: 'PhysicsScene', label: 'Physics scene', icon: 'target', colour: 'red' },
      ],
    },
  ],
  add,
  menu,
  summary: layer => {
    const prims = eachPrim(layer);
    const files = new Set(filesNamed(layer).map(one => one.asset)).size;
    return `${prims.length} ${prims.length === 1 ? 'prim' : 'prims'}, ${files} ${files === 1 ? 'file' : 'files'}`;
  },
};
export { lineFinder };
