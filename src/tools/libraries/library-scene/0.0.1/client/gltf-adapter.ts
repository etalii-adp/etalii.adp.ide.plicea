/* A glTF model as the page of the scene tools shows it (adapter.ts): the nodes of the scene that shows as the outline,
   and its meshes, materials, pictures and animations beside it, each by its key (nodes/3, materials/0). The same serves
   a .gltf file, whose document is its JSON, and a .glb file, whose document is the file as base64: a change is made to
   the JSON and written back the way the file was written, the binary buffer of a .glb file untouched. '/' is the key of
   the model itself. */
import {
  KEYS,
  choice,
  numbered,
  typed,
  type MenuEntry,
  type PropGroup,
  type PropRow,
  type PropSheet,
  type Sheets,
} from '../../../../../core/client/common/tool/kit';
import { base64Of, bytesOf } from '../../../../../core/platform/base64';
import {
  addMaterial,
  addNode,
  assignMaterial,
  duplicateNode,
  nodesAmong,
  placeNode,
  removeAnimation,
  removeNodes,
  rename,
  PICTURES,
  pictureOf,
  setImageFile,
  setLook,
  setPicture,
  type Picture,
  showScene,
  type Look,
} from '../gltf/edit';
import { assetFindings, placesOf } from '../gltf/findings';
import {
  countsOf,
  durationOf,
  glbOf,
  glbParts,
  gltfOf,
  gltfText,
  imageSource,
  keyOf,
  named,
  nameOf,
  outlineOf,
  placedOf,
  type Collection,
  type GltfJson,
  type Outline,
} from '../gltf/read';
import { hexOf, sharesOf, shown, typedNumber, why, type Adapter, type Box, type Row, type Working } from './adapter';
import { modelOf } from './gltf-stage';

export const MODEL = '/';
export interface GltfRead {
  readonly glb: boolean;
  /* the asset, where the file could be read */
  readonly json?: GltfJson;
  /* the text of its JSON, and the binary buffer of a .glb file */
  readonly said: string;
  readonly bin?: Uint8Array;
  readonly bytes: Uint8Array;
  readonly failed?: string;
}

function read(glb: boolean, text: string): GltfRead {
  let said = text;
  let bin: Uint8Array | undefined;
  let bytes = new Uint8Array();
  try {
    if (glb) {
      bytes = bytesOf(text);
      const parts = glbParts(bytes);
      said = parts.json;
      bin = parts.bin;
    } else {
      bytes = new TextEncoder().encode(text);
    }
    return { glb, json: gltfOf(said), said, ...(bin ? { bin } : {}), bytes };
  } catch (error) {
    return { glb, said, bytes, failed: why(error) };
  }
}
/* the document with its asset changed; answers the keys the change is about */
function changed(
  glb: boolean,
  text: string,
  by: (json: GltfJson) => readonly string[],
): { text: string; keys: readonly string[] } {
  const was = read(glb, text);
  if (!was.json) {
    throw new Error(`The file cannot be changed while it cannot be read: ${was.failed ?? 'it is no glTF asset'}.`);
  }
  const keys = by(was.json);
  return { text: glb ? base64Of(glbOf(JSON.stringify(was.json), was.bin)) : gltfText(was.json, text), keys };
}

/* what each picture of a material is called in the Properties: a PNG or JPEG file beside the model */
const PICTURE_LABELS: Readonly<Record<Picture, string>> = {
  colour: 'Colour picture',
  roughness: 'Roughness picture',
  bumps: 'Bumps picture',
  shadows: 'Shadows picture',
  glow: 'Glow picture',
};
const ICONS: Readonly<Record<Collection, string>> = {
  scenes: 'globe',
  nodes: 'shape-box',
  meshes: 'cube',
  materials: 'palette',
  textures: 'image',
  images: 'image',
  animations: 'motion',
  cameras: 'eye',
  skins: 'flow',
};
function nodeRows(outline: readonly Outline[], depth: number, rows: Row[]): Row[] {
  for (const one of outline) {
    rows.push({
      key: one.key,
      name: one.name,
      icon: one.carries.includes('camera')
        ? 'eye'
        : one.carries.includes('light')
          ? 'sparkle'
          : one.carries.includes('mesh')
            ? 'cube'
            : 'shape-box',
      note: one.carries.join(', ') || 'node',
      depth,
    });
    nodeRows(one.children, depth + 1, rows);
  }
  return rows;
}
const listed = (json: GltfJson, collection: Collection, note: (index: number) => string): Row[] =>
  ((json[collection] as unknown[] | undefined) ?? []).map((_one, index) => ({
    key: keyOf(collection, index),
    name: nameOf(json, keyOf(collection, index)),
    icon: ICONS[collection],
    note: note(index),
    depth: 0,
  }));

/** A glTF asset as the page of the scene tools shows it: of a .gltf file, or of a .glb file whose document is base64. */
export function gltfAdapter(glb: boolean): Adapter<GltfRead> {
  const edit = (
    sheets: Pick<Sheets<Box>, 'change' | 'host' | 'item'>,
    by: (json: GltfJson) => readonly string[],
    pick = true,
  ): void => {
    let picked: string | undefined;
    void sheets
      .change(
        box => {
          const made = changed(glb, box.text, by);
          box.text = made.text;
          picked = made.keys[0];
        },
        () => (pick && picked !== undefined ? picked : ''),
      )
      .catch((error: unknown) => {
        sheets.host.problems.failed(sheets.item, why(error));
      });
  };
  const three = (
    label: string,
    values: readonly number[],
    set: (values: [number, number, number]) => void,
    locked: boolean,
    unit?: string,
  ): PropRow[] =>
    ['X', 'Y', 'Z'].map((axis, index): PropRow => [
      `${label} ${axis}`,
      numbered(
        shown(values[index] ?? 0),
        value => {
          const number = typedNumber(value);
          if (number !== undefined) {
            const next: [number, number, number] = [values[0] ?? 0, values[1] ?? 0, values[2] ?? 0];
            next[index] = number;
            set(next);
          }
        },
        locked,
        unit ? { unit } : {},
      ),
    ]);
  const naming = (json: GltfJson, key: string, sheets: Sheets<Box>): PropRow => [
    'Name',
    typed(
      named(json, key)?.value.name ?? '',
      value => {
        edit(sheets, now => rename(now, key, value.trim()));
      },
      sheets.locked,
    ),
  ];

  function sheet(_text: string, parsed: GltfRead, key: string, sheets: Sheets<Box>): PropSheet | null {
    const json = parsed.json;
    if (!json) {
      return null;
    }
    const { locked } = sheets;
    if (key === MODEL) {
      const scenes = json.scenes ?? [];
      return {
        icon: 'cube',
        title: sheets.item.name,
        subtitle: glb ? 'GLB model' : 'glTF model',
        groups: [
          [
            'Model',
            [
              ['glTF version', json.asset?.version ?? ''],
              ['Made with', json.asset?.generator ?? ''],
              ['Copyright', json.asset?.copyright ?? ''],
              ...(scenes.length > 1
                ? [
                    [
                      'Scene that shows',
                      choice(
                        keyOf('scenes', json.scene ?? 0),
                        scenes.map((_one, index): [string, string] => [
                          keyOf('scenes', index),
                          nameOf(json, keyOf('scenes', index)),
                        ]),
                        value => {
                          edit(sheets, now => showScene(now, value), false);
                        },
                        locked,
                      ),
                    ] satisfies PropRow,
                  ]
                : []),
            ],
          ],
          [
            'Holds',
            [
              ['Nodes', String(json.nodes?.length ?? 0)],
              ['Meshes', String(json.meshes?.length ?? 0)],
              ['Materials', String(json.materials?.length ?? 0)],
              ['Pictures', String(json.images?.length ?? 0)],
              ['Animations', String(json.animations?.length ?? 0)],
              ['Extensions', (json.extensionsUsed ?? []).join(', ') || 'none'],
              ...(glb ? [['Size', `${Math.round(parsed.bytes.length / 1024)} KB`] satisfies PropRow] : []),
            ],
          ],
        ],
      };
    }
    const found = named(json, key);
    if (!found) {
      return null;
    }
    const head = { icon: ICONS[found.collection], title: nameOf(json, key) };
    if (found.collection === 'nodes') {
      const node = json.nodes?.[found.index];
      const placed = placedOf(node);
      const mesh = node?.mesh;
      const material = mesh === undefined ? undefined : json.meshes?.[mesh]?.primitives?.[0]?.material;
      const groups: PropGroup[] = [
        [
          'Node',
          [
            naming(json, key, sheets),
            ...(mesh === undefined ? [] : [['Mesh', nameOf(json, keyOf('meshes', mesh))] satisfies PropRow]),
          ],
        ],
        [
          'Place',
          [
            ...three(
              'Position',
              placed.translation,
              values => {
                edit(sheets, now => placeNode(now, key, { translation: values }));
              },
              locked,
            ),
            ...three(
              'Turned',
              placed.rotation,
              values => {
                edit(sheets, now => placeNode(now, key, { rotation: values }));
              },
              locked,
              '°',
            ),
            ...three(
              'Scale',
              placed.scale,
              values => {
                edit(sheets, now => placeNode(now, key, { scale: values }));
              },
              locked,
            ),
          ],
        ],
      ];
      if (mesh !== undefined) {
        groups.push([
          'Look',
          [
            [
              'Material',
              choice(
                material === undefined ? '' : keyOf('materials', material),
                [
                  ['', 'None'],
                  ...(json.materials ?? []).map((_one, index): [string, string] => [
                    keyOf('materials', index),
                    nameOf(json, keyOf('materials', index)),
                  ]),
                ],
                value => {
                  if (value) {
                    edit(sheets, now => [...assignMaterial(now, key, value), key].slice(-1));
                  }
                },
                locked,
              ),
            ],
          ],
        ]);
      }
      return { ...head, subtitle: 'Node', groups };
    }
    if (found.collection === 'materials') {
      const material = json.materials?.[found.index];
      const pbr = material?.pbrMetallicRoughness;
      const look = (to: Look): void => {
        edit(sheets, now => setLook(now, key, to));
      };
      const share = (label: string, value: number, set: (value: number) => void): PropRow => [
        label,
        numbered(
          shown(value),
          said => {
            const number = typedNumber(said);
            if (number !== undefined) {
              set(Math.max(0, Math.min(1, number)));
            }
          },
          locked,
          { min: 0, max: 1, step: 0.05 },
        ),
      ];
      const base = pbr?.baseColorFactor ?? [1, 1, 1, 1];
      return {
        ...head,
        subtitle: 'Material',
        groups: [
          [
            'Material',
            [
              naming(json, key, sheets),
              [
                'Colour',
                typed(
                  hexOf(base),
                  value => {
                    const shares = sharesOf(value);
                    if (shares) {
                      look({ baseColor: [...shares, base[3] ?? 1] });
                    }
                  },
                  locked,
                ),
              ],
              share('Opacity', base[3] ?? 1, value => {
                look({ baseColor: [base[0] ?? 1, base[1] ?? 1, base[2] ?? 1, value] });
              }),
              share('Metal', pbr?.metallicFactor ?? 1, value => {
                look({ metallic: value });
              }),
              share('Roughness', pbr?.roughnessFactor ?? 1, value => {
                look({ roughness: value });
              }),
              [
                'Glow',
                typed(
                  hexOf(material?.emissiveFactor ?? [0, 0, 0]),
                  value => {
                    const shares = sharesOf(value);
                    if (shares) {
                      look({ emissive: shares });
                    }
                  },
                  locked,
                ),
              ],
              [
                'See-through',
                choice(
                  material?.alphaMode ?? 'OPAQUE',
                  [
                    ['OPAQUE', 'Never'],
                    ['MASK', 'Cut out'],
                    ['BLEND', 'Blended'],
                  ],
                  value => {
                    look({ alphaMode: value });
                  },
                  locked,
                ),
              ],
              [
                'Both sides',
                choice(
                  material?.doubleSided ? 'Yes' : 'No',
                  ['No', 'Yes'],
                  value => {
                    look({ doubleSided: value === 'Yes' });
                  },
                  locked,
                ),
              ],
            ],
          ],
          [
            'Pictures',
            PICTURES.map((picture): PropRow => {
              const image = json.images?.[Number(pictureOf(json, key, picture).split('/')[1] ?? -1)];
              const from = image ? imageSource(image) : '';
              return [
                PICTURE_LABELS[picture],
                typed(
                  from,
                  value => {
                    if (value.trim() !== from) {
                      edit(sheets, now => setPicture(now, key, picture, value.trim() || null));
                    }
                  },
                  locked,
                ),
              ];
            }),
          ],
        ],
      };
    }
    if (found.collection === 'meshes') {
      const mesh = json.meshes?.[found.index];
      const counted = countsOf(json, mesh);
      return {
        ...head,
        subtitle: 'Mesh',
        groups: [
          [
            'Mesh',
            [
              naming(json, key, sheets),
              ['Parts', String(mesh?.primitives?.length ?? 0)],
              ['Vertices', String(counted.vertices)],
              ['Triangles', String(counted.triangles)],
            ],
          ],
        ],
      };
    }
    if (found.collection === 'images') {
      const image = json.images?.[found.index];
      return {
        ...head,
        subtitle: 'Picture',
        groups: [
          [
            'Picture',
            [
              naming(json, key, sheets),
              image?.uri !== undefined && !image.uri.startsWith('data:')
                ? [
                    'File',
                    typed(
                      image.uri,
                      value => {
                        if (value.trim() && value !== image.uri) {
                          edit(sheets, now => setImageFile(now, key, value.trim()));
                        }
                      },
                      locked,
                    ),
                  ]
                : ['Kept', imageSource(image)],
              ['Format', image?.mimeType ?? ''],
            ],
          ],
        ],
      };
    }
    if (found.collection === 'animations') {
      const animation = json.animations?.[found.index];
      return {
        ...head,
        subtitle: 'Animation',
        groups: [
          [
            'Animation',
            [
              naming(json, key, sheets),
              ['Takes', `${shown(durationOf(json, animation))} s`],
              [
                'Moves',
                [
                  ...new Set(
                    (animation?.channels ?? [])
                      .map(one => (one.target?.node === undefined ? '' : nameOf(json, keyOf('nodes', one.target.node))))
                      .filter(Boolean),
                  ),
                ].join(', '),
              ],
            ],
          ],
        ],
      };
    }
    return { ...head, subtitle: found.collection, groups: [[head.title, [naming(json, key, sheets)]]] };
  }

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
            edit(working, now => duplicateNode(now, node));
          },
        },
        {
          label: nodes.length > 1 ? `Remove ${nodes.length} Nodes` : 'Remove',
          icon: 'x',
          shortcut: KEYS.remove,
          disabled: working.locked,
          action: () => {
            edit(working, now => removeNodes(now, nodes), false);
          },
        },
      );
    } else if (first.startsWith('animations/')) {
      entries.push('-', {
        label: 'Remove Animation',
        icon: 'x',
        disabled: working.locked,
        action: () => {
          edit(working, now => removeAnimation(now, first), false);
        },
      });
    }
    return entries;
  }

  return {
    word: 'model',
    empty: () => {
      const start =
        '{\n  "asset": { "version": "2.0" },\n  "scene": 0,\n  "scenes": [{ "name": "Scene", "nodes": [] }],\n  "nodes": []\n}\n';
      return glb ? base64Of(glbOf(JSON.stringify(JSON.parse(start)))) : start;
    },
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
