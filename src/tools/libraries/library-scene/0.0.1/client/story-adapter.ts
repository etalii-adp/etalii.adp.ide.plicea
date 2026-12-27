/* The story of a scene as the page of the scene tools shows it (adapter.ts): its shots, interactions and effects as the
   tabs of the outline, the scene it is about drawn as the USD Scene draws it (usd-stage.ts), with the effects on it
   (effects.ts), and the storyline as what the bar of time plays: each shot seen through its camera, at its time codes,
   with its caption under the picture. A click on something of the scene does what its interaction says. The page
   holds the data of the YAML file; here it is passed as JSON, which every change is made of and written back to. The
   scene itself is never changed. */
import {
  choice,
  numbered,
  typed,
  type MenuEntry,
  type PropRow,
  type PropSheet,
  type Sheets,
} from '../../../../../core/client/common/tool/kit';
import { drop } from '../../../../../core/platform/drop';
import {
  addEffect,
  addInteraction,
  addShot,
  DOES,
  DOES_LABELS,
  drawnIn,
  EFFECT_LABELS,
  effectLabel,
  EFFECTS,
  emptyStory,
  entryOf,
  findingsOf,
  interactionOn,
  keyed,
  keyOf,
  lengthOf,
  moveShot,
  PARTS,
  removeEntries,
  secondsOf,
  showingAt,
  startOf,
  storyOf,
  type Does,
  type Effect,
  type EffectKind,
  type Interaction,
  type SceneKnown,
  type Shot,
  type StoryDocument,
} from '../story/document';
import { eachPrim, readUsd } from '../usd/read-usd';
import { shown, typedNumber, why, type Adapter, type Box, type Working } from './adapter';
import { effectOf, type Drawn } from './effects';
import type { Files } from './gltf-stage';
import type { Three } from './three';
import { stageOf } from './usd-stage';

export const STORYLINE = 'storyline';
const STAGE_TIME = 'stage';

interface Read {
  readonly doc: StoryDocument;
  readonly error?: string;
}
type Doc = StoryDocument;

/* the document as the text the page passes around, and back */
const textOf = (doc: Doc): string => JSON.stringify(doc);
function docOf(text: string): Doc {
  return storyOf(text.trim() ? (JSON.parse(text) as unknown) : emptyStory());
}
const changed = (text: string, by: (doc: Doc) => void): string => {
  const doc = docOf(text);
  by(doc);
  return textOf(doc);
};

/* ---- what is known of the scenes that were drawn, by their paths: what the Properties offer to choose from ---- */

interface Known extends SceneKnown {
  readonly paths: readonly string[];
  readonly lenses: readonly string[];
}
const scenes = new Map<string, Known>();
const NONE: readonly string[] = [];

/* a change of the story, which says in the Problems why it cannot be made */
function edit(
  sheets: Pick<Sheets<Box>, 'change' | 'host' | 'item'>,
  by: (doc: Doc) => string | undefined,
  pick = false,
): void {
  let made: string | undefined;
  void sheets
    .change(
      box => {
        /* what the page holds is read as the text it is passed around as, whatever holds it */
        const doc = docOf(textOf(storyOf(box)));
        made = by(doc);
        put(box, textOf(doc));
      },
      ...(pick ? [() => made ?? ''] : []),
    )
    .catch((error: unknown) => {
      sheets.host.problems.failed(sheets.item, why(error));
    });
}
/* puts the data of a text in what the page holds, key by key, so that what holds it stays the same thing */
function put(box: Box, text: string): void {
  const held = box as unknown as Record<string, unknown>;
  for (const key of Object.keys(held)) {
    drop(held, key);
  }
  Object.assign(held, docOf(text));
}

const last = (path: string): string => path.slice(path.lastIndexOf('/') + 1) || path;
const seconds = (value: number): string => `${shown(value)} s`;

/* ---- the Properties ---- */

/* a prim of the scene: one of those the scene has where it was drawn, typed in otherwise */
function primField(
  now: string,
  paths: readonly string[],
  set: (path: string) => void,
  locked: boolean,
  none?: string,
): PropRow[1] {
  if (!paths.length) {
    return typed(
      now,
      value => {
        set(value.trim());
      },
      locked,
    );
  }
  const options: Array<readonly [string, string]> = [
    ...(none === undefined ? [] : ([['', none]] as const)),
    ...(now && !paths.includes(now) ? ([[now, `${now} (not in the scene)`]] as const) : []),
    ...paths.map(path => [path, path] as const),
  ];
  return choice(now, options, set, locked);
}
function setOrDrop<T extends object, K extends keyof T>(one: T, key: K, value: T[K] | undefined): void {
  if (value === undefined || value === '') {
    drop(one, key);
  } else {
    one[key] = value;
  }
}
function named(part: 'shots' | 'interactions' | 'effects', id: string, name: string, sheets: Sheets<Box>): PropRow {
  return [
    'Name',
    typed(
      name,
      value => {
        if (value.trim() && value.trim() !== name) {
          edit(sheets, doc => {
            const one = doc[part].find(entry => entry.id === id);
            if (one) {
              one.name = value.trim();
            }
            return undefined;
          });
        }
      },
      sheets.locked,
    ),
  ];
}

function shotSheet(doc: Doc, shot: Shot, sheets: Sheets<Box>): PropSheet {
  const { locked } = sheets;
  const known = scenes.get(doc.scene);
  const set = (by: (one: Shot) => void): void => {
    edit(sheets, now => {
      const one = now.shots.find(entry => entry.id === shot.id);
      if (one) {
        by(one);
      }
      return undefined;
    });
  };
  const code = (label: string, key: 'from' | 'to'): PropRow => [
    label,
    numbered(
      typeof shot[key] === 'number' ? shown(shot[key]) : '',
      said => {
        set(one => {
          setOrDrop(one, key, typedNumber(said));
        });
      },
      locked,
      { hint: 'A time code of the scene' },
    ),
  ];
  const at = startOf(doc, shot.id) ?? 0;
  return {
    icon: 'motion',
    title: shot.name || 'Shot',
    subtitle: `Shot ${doc.shots.indexOf(shot) + 1} of ${doc.shots.length}, from ${seconds(at)}`,
    groups: [
      [
        'Shot',
        [
          named('shots', shot.id, shot.name, sheets),
          [
            'Shown for',
            numbered(
              shown(secondsOf(shot)),
              said => {
                const number = typedNumber(said);
                if (number !== undefined) {
                  set(one => {
                    one.seconds = number;
                  });
                }
              },
              locked,
              { min: 0.1, unit: 's' },
            ),
          ],
          [
            'Caption',
            typed(
              shot.caption ?? '',
              value => {
                set(one => {
                  setOrDrop(one, 'caption', value.trim());
                });
              },
              locked,
              true,
            ),
          ],
        ],
      ],
      [
        'What it shows',
        [
          [
            'Camera',
            primField(
              shot.camera ?? '',
              known?.lenses ?? NONE,
              path => {
                set(one => {
                  setOrDrop(one, 'camera', path);
                });
              },
              locked,
              'The view as it is',
            ),
          ],
          code('From time code', 'from'),
          code('To time code', 'to'),
        ],
      ],
    ],
  };
}
function interactionSheet(doc: Doc, one: Interaction, sheets: Sheets<Box>): PropSheet {
  const { locked } = sheets;
  const known = scenes.get(doc.scene);
  const set = (by: (entry: Interaction) => void): void => {
    edit(sheets, now => {
      const found = now.interactions.find(entry => entry.id === one.id);
      if (found) {
        by(found);
      }
      return undefined;
    });
  };
  return {
    icon: 'target',
    title: one.name || 'Interaction',
    subtitle: 'Interaction',
    groups: [
      [
        'Interaction',
        [
          named('interactions', one.id, one.name, sheets),
          [
            'When this is clicked',
            primField(
              one.on,
              known?.paths ?? NONE,
              path => {
                set(entry => {
                  entry.on = path;
                });
              },
              locked,
            ),
          ],
          [
            'It',
            choice(
              one.does,
              DOES.map(does => [does, DOES_LABELS[does]] as const),
              value => {
                set(entry => {
                  entry.does = value as Does;
                  if (entry.does === 'go') {
                    delete entry.text;
                    entry.shot ??= doc.shots[0]?.id;
                  } else {
                    delete entry.shot;
                    entry.text ??= entry.name;
                  }
                });
              },
              locked,
            ),
          ],
          ...(one.does === 'go'
            ? [
                [
                  'Shot',
                  choice(
                    one.shot ?? '',
                    [
                      ...(one.shot && doc.shots.some(shot => shot.id === one.shot)
                        ? []
                        : ([['', 'Choose a shot']] as const)),
                      ...doc.shots.map(shot => [shot.id, shot.name || shot.id] as const),
                    ],
                    value => {
                      set(entry => {
                        setOrDrop(entry, 'shot', value);
                      });
                    },
                    locked,
                  ),
                ] satisfies PropRow,
              ]
            : [
                [
                  'Text',
                  typed(
                    one.text ?? '',
                    value => {
                      set(entry => {
                        setOrDrop(entry, 'text', value.trim());
                      });
                    },
                    locked,
                    true,
                  ),
                ] satisfies PropRow,
              ]),
        ],
      ],
    ],
  };
}
function effectSheet(doc: Doc, one: Effect, sheets: Sheets<Box>): PropSheet {
  const { locked } = sheets;
  const known = scenes.get(doc.scene);
  const set = (by: (entry: Effect) => void): void => {
    edit(sheets, now => {
      const found = now.effects.find(entry => entry.id === one.id);
      if (found) {
        by(found);
      }
      return undefined;
    });
  };
  const inShot = (shot: Shot): PropRow => [
    shot.name || shot.id,
    choice(
      one.shots?.includes(shot.id) ? 'Yes' : 'No',
      ['No', 'Yes'],
      value => {
        set(entry => {
          const had = (entry.shots ?? []).filter(id => id !== shot.id);
          const next = value === 'Yes' ? [...had, shot.id] : had;
          /* in the order of the storyline */
          setOrDrop(
            entry,
            'shots',
            next.length ? doc.shots.map(each => each.id).filter(id => next.includes(id)) : undefined,
          );
        });
      },
      locked,
    ),
  ];
  return {
    icon: 'sparkle',
    title: one.name || 'Effect',
    subtitle: `Effect: ${EFFECT_LABELS[one.kind]}`,
    groups: [
      [
        'Effect',
        [
          named('effects', one.id, one.name, sheets),
          [
            'Kind',
            choice(
              one.kind,
              EFFECTS.map(kind => [kind, EFFECT_LABELS[kind]] as const),
              value => {
                set(entry => {
                  entry.kind = value as EffectKind;
                });
              },
              locked,
            ),
          ],
          [
            'Drawn at',
            primField(
              one.on,
              known?.paths ?? NONE,
              path => {
                set(entry => {
                  entry.on = path;
                });
              },
              locked,
            ),
          ],
          [
            'Colour',
            typed(
              one.color ?? '',
              value => {
                const said = value.trim();
                if (!said || /^#[0-9a-fA-F]{6}$/.test(said)) {
                  set(entry => {
                    setOrDrop(entry, 'color', said.toLowerCase());
                  });
                }
              },
              locked,
            ),
          ],
          [
            'Size',
            numbered(
              shown(one.size ?? 1),
              said => {
                const number = typedNumber(said);
                set(entry => {
                  setOrDrop(entry, 'size', number === undefined || number === 1 ? undefined : number);
                });
              },
              locked,
              { min: 0.1, max: 100, step: 0.1 },
            ),
          ],
        ],
      ],
      ...(doc.shots.length
        ? [
            [
              one.shots?.length
                ? 'Drawn in these shots'
                : 'Drawn in every shot; choose shots to draw it in those alone',
              doc.shots.map(inShot),
            ] satisfies PropSheet['groups'][number],
          ]
        : []),
    ],
  };
}
function storySheet(doc: Doc, sheets: Sheets<Box>): PropSheet {
  return {
    icon: 'motion',
    title: 'Story',
    subtitle: `${doc.shots.length} ${doc.shots.length === 1 ? 'shot' : 'shots'}, ${seconds(lengthOf(doc))}`,
    groups: [
      [
        'Scene',
        [
          [
            'File',
            typed(
              doc.scene,
              value => {
                if (value.trim() !== doc.scene) {
                  edit(sheets, now => {
                    now.scene = value.trim();
                    return undefined;
                  });
                }
              },
              sheets.locked,
            ),
          ],
        ],
      ],
    ],
  };
}

/* ---- adding ---- */

const ADDS: Readonly<Record<string, (doc: Doc, picked: readonly string[]) => string>> = {
  shot: (doc, picked) => {
    const after = picked.map(keyed).find(one => one?.part === 'shots')?.id;
    const before = after ? doc.shots.find(shot => shot.id === after) : doc.shots[doc.shots.length - 1];
    return addShot(doc, before?.camera ? { camera: before.camera } : {}, after);
  },
  go: (doc, picked) => {
    const shot = picked.map(keyed).find(one => one?.part === 'shots')?.id ?? doc.shots[0]?.id;
    return addInteraction(doc, { on: firstPrim(doc), does: 'go', ...(shot ? { shot } : {}) });
  },
  say: doc => addInteraction(doc, { on: firstPrim(doc), does: 'say', text: 'Say here what this is' }),
  ...Object.fromEntries(
    EFFECTS.map(kind => [kind, (doc: Doc): string => addEffect(doc, { kind, on: firstPrim(doc) })] as const),
  ),
};
/* what a new interaction or effect is put on until a person says where: the first prim of the scene that is drawn */
const firstPrim = (doc: Doc): string => scenes.get(doc.scene)?.paths[0] ?? '';
function add(text: string, entry: string, picked: readonly string[]): { text: string; keys: readonly string[] } {
  const doc = docOf(text);
  const made = ADDS[entry]?.(doc, picked);
  return { text: textOf(doc), keys: made ? [made] : [] };
}

/* ---- the menu ---- */

function menu(_text: string, read: Read, keys: readonly string[], working: Working): MenuEntry[] {
  const { doc } = read;
  const first = keys[0] ? keyed(keys[0]) : undefined;
  const adds = (label: string, entry: string, icon: string): MenuEntry => ({
    label,
    icon,
    disabled: working.locked,
    action: () => {
      edit(working, now => ADDS[entry]?.(now, keys), true);
    },
  });
  const entries: MenuEntry[] = [
    {
      label: 'Add',
      icon: 'plus',
      submenu: [
        adds('Shot', 'shot', 'motion'),
        '-',
        adds('Click That Goes to a Shot', 'go', 'target'),
        adds('Click That Says a Text', 'say', 'target'),
        '-',
        ...EFFECTS.map(kind => adds(EFFECT_LABELS[kind], kind, 'sparkle')),
      ],
    },
  ];
  if (first?.part === 'shots') {
    const at = startOf(doc, first.id);
    const moves = (label: string, by: -1 | 1, icon: string): MenuEntry => ({
      label,
      icon,
      disabled:
        working.locked ||
        doc.shots.findIndex(shot => shot.id === first.id) + by < 0 ||
        doc.shots.findIndex(shot => shot.id === first.id) + by >= doc.shots.length,
      action: () => {
        edit(working, now => {
          moveShot(now, first.id, by);
          return undefined;
        });
      },
    });
    entries.push(
      '-',
      {
        label: 'Go to This Shot',
        icon: 'play',
        disabled: at === undefined,
        action: () => {
          working.go({ clip: STORYLINE, seconds: at ?? 0 });
        },
      },
      moves('Move Earlier', -1, 'left'),
      moves('Move Later', 1, 'right'),
    );
  }
  if (first?.part === 'interactions') {
    const one = doc.interactions.find(entry => entry.id === first.id);
    const at = one?.does === 'go' && one.shot ? startOf(doc, one.shot) : undefined;
    entries.push(
      '-',
      {
        label: 'Look at What Is Clicked',
        icon: 'target',
        disabled: !one?.on,
        action: () => {
          working.frame(one?.on ? [one.on] : []);
        },
      },
      {
        label: 'Go Where It Goes',
        icon: 'play',
        disabled: at === undefined,
        action: () => {
          working.go({ clip: STORYLINE, seconds: at ?? 0 });
        },
      },
    );
  }
  if (first?.part === 'effects') {
    const one = doc.effects.find(entry => entry.id === first.id);
    entries.push('-', {
      label: 'Look at It',
      icon: 'target',
      disabled: !one?.on,
      action: () => {
        working.frame(one?.on ? [one.on] : []);
      },
    });
  }
  if (first) {
    entries.push('-', {
      label: keys.length > 1 ? `Remove ${keys.length} Entries` : 'Remove',
      icon: 'trash',
      disabled: working.locked,
      action: () => {
        edit(
          working,
          now => {
            removeEntries(now, keys);
            return '';
          },
          true,
        );
      },
    });
  }
  return entries;
}

/* ---- drawing ---- */

/* the files a scene names, read from the folder the scene is in */
const under = (files: Files, folder: string): Files => (folder ? { bytes: path => files.bytes(folder + path) } : files);

export const storyAdapter: Adapter<Read> = {
  word: 'story',
  holds: {
    text: held => textOf(storyOf(held)),
    put,
    empty: () => emptyStory() as unknown as Box,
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
  findings: ({ doc }) => findingsOf(doc, scenes.get(doc.scene)),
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
      scenes.set(doc.scene, {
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
