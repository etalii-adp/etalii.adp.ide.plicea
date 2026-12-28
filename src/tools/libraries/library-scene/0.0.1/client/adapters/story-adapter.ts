/* The story of a scene as the page of the scene tools shows it (adapter.ts): its shots, interactions and effects as the
   tabs of the outline, the scene it is about drawn as the USD Scene draws it (usd-stage.ts), with the effects on it
   (effects.ts), and the storyline as what the bar of time plays: each shot seen through its camera, at its time codes,
   with its caption under the picture. A click on something of the scene does what its interaction says. The page
   holds the data of the YAML file; here it is passed as JSON, which every change is made of and written back to. The
   scene itself is never changed. */
import type { Files } from '../gltf-stage';
import { type Adapter, type Box, why } from './adapter';
import {
  type Read,
  STAGE_TIME,
  STORYLINE,
  changed,
  docOf,
  interactionSheet,
  knowsScene,
  last,
  put,
  sceneAt,
  seconds,
  shotSheet,
  textOf,
} from './story-adapter/story-sheets';
import {
  EFFECTS,
  EFFECT_LABELS,
  type Effect,
  type Interaction,
  PARTS,
  type Shot,
  drawnIn,
  effectLabel,
  emptyStory,
  entryOf,
  interactionOn,
  keyOf,
  keyed,
  lengthOf,
  removeEntries,
  secondsOf,
  showingAt,
  startOf,
  storyOf,
} from '../../story/document';
import { findingsOf } from '../../story/findings';
import { eachPrim, readUsd } from '../../usd/read-usd';
import { stageOf } from '../usd-stage';
import type { Three } from '../three';
import { type Drawn, effectOf } from '../effects';
import { add, effectSheet, menu, storySheet } from './story-adapter/story-menu';
import { knownAs } from '../../../../../../core/platform/fields';

/* ---- drawing ---- */

/* the files a scene names, read from the folder the scene is in */
const under = (files: Files, folder: string): Files => (folder ? { bytes: path => files.bytes(folder + path) } : files);

export const storyAdapter: Adapter<Read> = {
  word: 'story',
  holds: {
    text: held => textOf(storyOf(held)),
    put,
    empty: () => knownAs<Box>(emptyStory()),
  },
  empty: () => textOf(emptyStory()),
  read: text => {
    try {
      return { doc: docOf(text) };
    } catch (error) {
      return { doc: emptyStory(), error: why(error) };
    }
  },
  unreadable: read => read.error,
  sections: ({ doc }) => [
    {
      id: 'shots',
      label: 'Storyline',
      rows: doc.shots.map(shot => ({
        key: keyOf('shots', shot.id),
        name: shot.name || shot.id,
        icon: 'motion',
        note: `${seconds(secondsOf(shot))}${shot.camera ? `, ${last(shot.camera)}` : ''}`,
        depth: 0,
      })),
      none: 'The story has no shots yet. Add one from the Toolbox.',
    },
    {
      id: 'interactions',
      label: 'Interactions',
      rows: doc.interactions.map(one => ({
        key: keyOf('interactions', one.id),
        name: one.name || one.id,
        icon: 'target',
        note: one.on ? `on ${last(one.on)}` : 'on nothing yet',
        depth: 0,
      })),
      none: 'Nothing of the scene does anything when it is clicked.',
    },
    {
      id: 'effects',
      label: 'Effects',
      rows: doc.effects.map(one => ({
        key: keyOf('effects', one.id),
        name: one.name || one.id,
        icon: 'sparkle',
        note: `${effectLabel(one.kind)}${one.on ? ` at ${last(one.on)}` : ''}`,
        depth: 0,
      })),
      none: 'Nothing is drawn on the scene beside what it holds.',
    },
  ],
  findings: ({ doc }) => findingsOf(doc, sceneAt(doc.scene)),
  build: async (kit, { doc }, files, redraw) => {
    const { THREE } = kit;
    const missed: string[] = [];
    let text = '';
    if (doc.scene.trim()) {
      try {
        text = new TextDecoder().decode(await files.bytes(doc.scene));
      } catch {
        missed.push(`the scene ${doc.scene} cannot be read`);
      }
    } else {
      missed.push('the story names no scene');
    }
    const layer = readUsd(text || '#usda 1.0\n');
    const folder = doc.scene.includes('/') ? doc.scene.slice(0, doc.scene.lastIndexOf('/') + 1) : '';
    const stage = stageOf(kit, layer, under(files, folder), redraw);
    if (text) {
      const prims = eachPrim(layer).filter(prim => prim.specifier === 'def');
      const lenses = prims.filter(prim => prim.type === 'Camera').map(prim => prim.path);
      const paths = prims.map(prim => prim.path);
      knowsScene(doc.scene, {
        paths,
        lenses,
        prims: new Set(paths),
        cameras: new Set(lenses),
        ...(stage.moves ? { start: stage.start, end: stage.end } : {}),
      });
    }
    /* the objects of the prims, by their paths */
    const objects = new Map<string, Three.Object3D>();
    stage.root.traverse(object => {
      const key = object.userData.key as string | undefined;
      if (key && !objects.has(key)) {
        objects.set(key, object);
      }
    });
    const units = 1 / (stage.metersPerUnit || 1);
    const drawn: Array<{ effect: Effect; holder: Three.Group; made: Drawn; target: Three.Object3D }> = [];
    for (const effect of doc.effects) {
      const target = objects.get(effect.on);
      if (!target || !EFFECTS.includes(effect.kind)) {
        continue;
      }
      const made = effectOf(kit, effect.kind, effect.color, typeof effect.size === 'number' ? effect.size : 1, units);
      const holder = new THREE.Group();
      holder.scale.setScalar(units);
      if (stage.zUp) {
        holder.rotation.x = Math.PI / 2;
      }
      holder.userData.key = keyOf('effects', effect.id);
      holder.add(made.object);
      stage.root.add(holder);
      drawn.push({ effect, holder, made, target });
    }
    const box = new THREE.Box3();
    const inverse = new THREE.Matrix4();
    const middle = new THREE.Vector3();
    const size = new THREE.Vector3();
    /* puts every effect where what it is drawn at is now, as it looks at a moment */
    const effectsAt = (shot: Shot | undefined, all: boolean, at: number): void => {
      if (!drawn.length) {
        return;
      }
      stage.root.updateMatrixWorld(true);
      inverse.copy(stage.root.matrixWorld).invert();
      for (const { effect, holder, made, target } of drawn) {
        holder.visible = false;
        box.setFromObject(target);
        if (box.isEmpty() || !(all || drawnIn(effect, shot))) {
          continue;
        }
        box.applyMatrix4(inverse);
        box.getCenter(middle);
        box.getSize(size);
        const up = stage.zUp ? 'z' : 'y';
        const reach = (Math.max(size.x, size.y, size.z) / 2) * (stage.metersPerUnit || 1);
        const flat = (Math.max(size.x, stage.zUp ? size.y : size.z) / 2) * (stage.metersPerUnit || 1);
        holder.position.copy(middle);
        if (effect.kind === 'smoke' || effect.kind === 'sparks') {
          holder.position[up] = box.max[up];
        } else if (effect.kind === 'pulse') {
          holder.position[up] = box.min[up] + 0.02 * units;
        }
        holder.visible = true;
        made.at(at, effect.kind === 'pulse' ? flat : reach);
      }
    };
    const perSecond = stage.perSecond || 24;
    const length = lengthOf(doc);
    const clips = [
      ...(doc.shots.length ? [{ id: STORYLINE, label: 'Storyline', seconds: length }] : []),
      ...(stage.moves
        ? [{ id: STAGE_TIME, label: 'Stage time', seconds: (stage.end - stage.start) / perSecond, step: 1 / perSecond }]
        : []),
    ];
    effectsAt(doc.shots[0], !doc.shots.length, 0);
    return {
      root: stage.root,
      zUp: stage.zUp,
      scale: stage.metersPerUnit,
      cameras: stage.cameras,
      ...(clips.length
        ? {
            playing: {
              clips,
              at: (clip: string, at: number) => {
                if (clip === STORYLINE) {
                  const showing = showingAt(doc, at);
                  stage.at(showing?.code ?? stage.start);
                  effectsAt(showing?.shot, false, at);
                } else {
                  stage.at(stage.start + at * perSecond);
                  effectsAt(undefined, true, at);
                }
              },
              said: (clip: string, at: number) => {
                if (clip !== STORYLINE) {
                  return `Time code ${Math.round((stage.start + at * perSecond) * 10) / 10}`;
                }
                const showing = showingAt(doc, at);
                return showing
                  ? `Shot ${showing.index + 1} of ${doc.shots.length}: ${showing.shot.name || showing.shot.id}`
                  : '';
              },
              through: (clip: string, at: number) =>
                clip === STORYLINE ? (showingAt(doc, at)?.shot.camera ?? '') : undefined,
              caption: (clip: string, at: number) =>
                clip === STORYLINE ? (showingAt(doc, at)?.shot.caption ?? '') : '',
            },
          }
        : {}),
      missed: () => [...missed, ...stage.missed],
      loaded: stage.loaded.then(() => {
        /* the models a scene refers to are there now: the effects on them are put where they are */
        effectsAt(doc.shots[0], !doc.shots.length, 0);
      }),
    };
  },
  pressed: ({ doc }, key) => {
    if (!key.startsWith('/')) {
      return undefined;
    }
    const one = interactionOn(doc, key);
    if (one?.does === 'go' && one.shot) {
      const at = startOf(doc, one.shot);
      return at === undefined ? {} : { moment: { clip: STORYLINE, seconds: at } };
    }
    return one?.does === 'say' && one.text ? { says: one.text } : {};
  },
  places: () => false,
  placed: text => text,
  all: ({ doc }) => PARTS.flatMap(part => doc[part].map(one => keyOf(part, one.id))),
  remove: (text, keys) =>
    changed(text, doc => {
      removeEntries(doc, keys);
    }),
  sheet: (_text, { doc }, key, sheets) => {
    if (!key) {
      return storySheet(doc, sheets);
    }
    const one = entryOf(doc, key);
    const part = keyed(key)?.part;
    if (!one || !part) {
      return null;
    }
    return part === 'shots'
      ? shotSheet(doc, one as Shot, sheets)
      : part === 'interactions'
        ? interactionSheet(doc, one as Interaction, sheets)
        : effectSheet(doc, one as Effect, sheets);
  },
  offers: [
    {
      title: 'Storyline',
      entries: [{ id: 'shot', label: 'Shot', icon: 'motion', colour: 'blue' }],
    },
    {
      title: 'Interactions',
      entries: [
        { id: 'go', label: 'Click goes to a shot', icon: 'target', colour: 'purple' },
        { id: 'say', label: 'Click says a text', icon: 'target', colour: 'purple' },
      ],
    },
    {
      title: 'Effects',
      entries: EFFECTS.map(kind => ({ id: kind, label: EFFECT_LABELS[kind], icon: 'sparkle', colour: 'amber' })),
    },
  ],
  add,
  menu,
  summary: ({ doc }) =>
    `${doc.scene || 'No scene'}: ${doc.shots.length} ${doc.shots.length === 1 ? 'shot' : 'shots'} (${seconds(lengthOf(doc))}), ${doc.interactions.length} ${doc.interactions.length === 1 ? 'interaction' : 'interactions'}, ${doc.effects.length} ${doc.effects.length === 1 ? 'effect' : 'effects'}`,
};
