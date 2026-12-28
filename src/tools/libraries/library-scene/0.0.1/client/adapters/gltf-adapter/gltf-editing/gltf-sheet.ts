/* The Properties of what is selected in a glTF scene. */
import { type GltfRead, ICONS, MODEL, PICTURE_LABELS } from '../../gltf-adapter';
import {
  type PropGroup,
  type PropRow,
  type PropSheet,
  type Sheets,
  choice,
  numbered,
  typed,
} from '../../../../../../../../core/client/portal/tool/kit';
import { type Box, hexOf, sharesOf, shown, typedNumber } from '../../adapter';
import { keyOf, nameOf, named } from '../../../../gltf/read';
import { PICTURES, assignMaterial, pictureOf, setImageFile, setPicture, showScene } from '../../../../gltf/edit';
import { countsOf, durationOf, imageSource, placedOf } from '../../../../gltf/placed-of';
import { type Look, placeNode, setLook } from '../../../../gltf/nodes';
import type { GltfEditsParts } from './gltf-edits';

/** What the rest of it takes of this. */
export interface GltfSheetParts {
  readonly sheet: (_text: string, parsed: GltfRead, key: string, sheets: Sheets<Box>) => PropSheet | null;
}

/** The Properties of what is selected in a glTF scene. */
export function makeGltfSheet(glb: boolean, { edit, naming, three, editPart }: GltfEditsParts): GltfSheetParts {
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
                          edit(sheets, (now, where) => showScene(now, where.one(value)), false);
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
                editPart(sheets, key, (now, at) => placeNode(now, at, { translation: values }));
              },
              locked,
            ),
            ...three(
              'Turned',
              placed.rotation,
              values => {
                editPart(sheets, key, (now, at) => placeNode(now, at, { rotation: values }));
              },
              locked,
              '°',
            ),
            ...three(
              'Scale',
              placed.scale,
              values => {
                editPart(sheets, key, (now, at) => placeNode(now, at, { scale: values }));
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
                    edit(sheets, (now, where) => assignMaterial(now, where.one(key), where.one(value)));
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
        editPart(sheets, key, (now, at) => setLook(now, at, to));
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
                      editPart(sheets, key, (now, at) => setPicture(now, at, picture, value.trim() || null));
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
                          editPart(sheets, key, (now, at) => setImageFile(now, at, value.trim()));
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
  return { sheet };
}
