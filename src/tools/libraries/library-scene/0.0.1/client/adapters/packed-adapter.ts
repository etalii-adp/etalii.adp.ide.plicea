/* A binary USD file as the page of the scene tools shows it (adapter.ts): a crate file (.usdc, or a .usd that is one)
   or a package (.usdz), read to look at (usd/packed.ts). The outline is the prims of its layer by their paths, with its
   materials and the files of a package beside it; the Properties say what a prim holds. Nothing of it is changed here:
   no TypeScript library writes a crate file, so the handles, the Toolbox and Delete do nothing to it. The document is
   the file as base64. '/' is the key of the layer itself. */
import type { MenuEntry, PropGroup, PropSheet } from '../../../../../../core/client/portal/tool/kit';
import { bytesOf } from '../../../../../../core/platform/texts/base64';
import { readPacked, type Packed, type PackedPrim } from '../../usd/packed';
import { groupOf, labelOf } from '../../usd/schema';
import type { Adapter, Row, Section, Working } from './adapter';
import { packedStage } from '../packed-stage';

const LAYER = '/';
const FILE = 'file:';
export interface PackedRead {
  readonly bytes: Uint8Array;
  readonly packed: Packed;
}

const ICONS: Readonly<Record<string, string>> = {
  group: 'shape-box',
  geometry: 'cube',
  camera: 'eye',
  light: 'sparkle',
  shading: 'palette',
  skeleton: 'flow',
  physics: 'target',
  other: 'shape-oval',
};
const FORMS: Readonly<Record<Packed['form'], string>> = {
  crate: 'a crate file',
  package: 'a package',
  text: 'a text layer',
};
const sized = (bytes: number): string =>
  bytes < 1024
    ? `${bytes} bytes`
    : bytes < 1024 * 1024
      ? `${Math.round(bytes / 102.4) / 10} KB`
      : `${Math.round(bytes / 104857.6) / 10} MB`;
const rowOf = (prim: PackedPrim): Row => ({
  key: prim.path,
  name: prim.name,
  icon: ICONS[groupOf(prim.type)] ?? 'shape-oval',
  note: labelOf(prim.type),
  depth: prim.depth + 1,
});
const moves = (prim: PackedPrim): boolean => prim.attributes.some(attribute => attribute.samples > 0);

/* the last file read: the page asks for it on every draw, and a package is megabytes */
let last: { readonly text: string; readonly read: PackedRead } | undefined;
function read(text: string): PackedRead {
  if (last?.text === text) {
    return last.read;
  }
  let bytes: Uint8Array;
  try {
    bytes = bytesOf(text);
  } catch {
    bytes = new Uint8Array();
  }
  const made = { bytes, packed: readPacked(bytes) };
  last = { text, read: made };
  return made;
}

function sheet(parsed: PackedRead, key: string): PropSheet | null {
  const { packed } = parsed;
  if (key === LAYER || !key) {
    return {
      icon: 'globe',
      title: 'Stage',
      subtitle: 'USD layer',
      groups: [
        [
          'File',
          [
            ['Form', FORMS[packed.form]],
            ...(packed.layer ? [['Layer', packed.layer] as [string, string]] : []),
            ['Size', sized(parsed.bytes.length)],
            ['Prims', String(packed.prims.length)],
          ],
        ],
        ...(packed.said.length
          ? [['Stage', packed.said.map(([label, value]) => [label, value] as [string, string])] as PropGroup]
          : []),
      ],
    };
  }
  if (key.startsWith(FILE)) {
    const entry = packed.entries.find(one => one.name === key.slice(FILE.length));
    return entry
      ? {
          icon: 'image',
          title: entry.name,
          subtitle: 'File of the package',
          groups: [
            [
              'File',
              [
                ['Name', entry.name],
                ['Size', sized(entry.size)],
                ['Kept', entry.method === 0 ? 'As it is' : 'Compressed'],
              ],
            ],
          ],
        }
      : null;
  }
  const prim = packed.prims.find(one => one.path === key);
  if (!prim) {
    return null;
  }
  return {
    icon: ICONS[groupOf(prim.type)] ?? 'shape-oval',
    title: prim.name,
    subtitle: labelOf(prim.type),
    groups: [
      [
        'Prim',
        [
          ['Name', prim.name],
          ['Path', prim.path],
          ['Type', prim.type || 'none'],
        ],
      ],
      ...(prim.attributes.length
        ? [
            [
              'Properties',
              prim.attributes.map(
                attribute =>
                  [
                    attribute.name,
                    attribute.samples ? `${attribute.samples} time samples` : attribute.said || attribute.type,
                  ] as [string, string],
              ),
            ] as PropGroup,
          ]
        : []),
    ],
  };
}

/** A binary USD file as the page of the scene tools shows it, to look at. */
export const packedAdapter: Adapter<PackedRead> = {
  word: 'scene',
  viewOnly: true,
  empty: () => '',
  read,
  unreadable: parsed => parsed.packed.unreadable,
  sections: parsed => {
    const { packed } = parsed;
    const scene: Row[] = [
      { key: LAYER, name: 'Stage', icon: 'globe', note: FORMS[packed.form], depth: 0 },
      ...packed.prims.map(rowOf),
    ];
    const sections: Section[] = [
      { id: 'scene', label: 'Scene', rows: scene, none: 'The layer has no prims.' },
      {
        id: 'materials',
        label: 'Materials',
        rows: packed.prims
          .filter(prim => prim.type === 'Material')
          .map(prim => ({ ...rowOf(prim), note: prim.path, depth: 0 })),
        none: 'The layer has no materials.',
      },
      {
        id: 'animations',
        label: 'Animations',
        rows: packed.prims.filter(moves).map(prim => ({ ...rowOf(prim), note: 'moves over time', depth: 0 })),
        none: 'Nothing in the layer moves over time.',
      },
    ];
    if (packed.form === 'package') {
      sections.push({
        id: 'files',
        label: 'Files',
        rows: packed.entries.map(entry => ({
          key: `${FILE}${entry.name}`,
          name: entry.name,
          icon: entry.name === packed.layer ? 'globe' : 'image',
          note: sized(entry.size),
          depth: 0,
        })),
        none: 'The package holds no file.',
      });
    }
    return sections;
  },
  findings: parsed =>
    parsed.packed.findings.map(({ severity, message, line }) => ({ severity, message, ...(line ? { line } : {}) })),
  build: async (kit, parsed, _files, redraw) => {
    const stage = await packedStage(kit, parsed.bytes, new Set(parsed.packed.prims.map(prim => prim.path)), redraw);
    let playing = '';
    const clips = new Map<string, (typeof stage.clips)[number]>(
      stage.clips.map((clip, index) => [`clip/${index}`, clip]),
    );
    return {
      root: stage.root,
      /* the loader has turned a layer whose Z points up already */
      zUp: false,
      scale: 1,
      cameras: new Map(),
      ...(clips.size
        ? {
            playing: {
              clips: [...clips].map(([id, clip], index) => ({
                id,
                label:
                  clip.name && clip.name !== 'TransformAnimation'
                    ? clip.name
                    : clips.size > 1
                      ? `Movement ${index + 1}`
                      : 'Movement',
                seconds: clip.duration,
              })),
              at: (id: string, seconds: number) => {
                const clip = clips.get(id);
                if (!clip) {
                  return;
                }
                if (playing !== id) {
                  stage.mixer.stopAllAction();
                  stage.mixer.clipAction(clip).play();
                  playing = id;
                }
                stage.mixer.setTime(Math.min(seconds, Math.max(0, clip.duration - 1e-4)));
              },
            },
          }
        : {}),
      missed: () => [],
      loaded: Promise.resolve(),
    };
  },
  places: () => false,
  placed: text => text,
  all: parsed => parsed.packed.prims.map(prim => prim.path),
  remove: text => text,
  sheet: (_text, parsed, key) => sheet(parsed, key),
  offers: [],
  add: () => {
    throw new Error('A binary USD file is looked at here, and not changed.');
  },
  menu: (_text, _parsed, keys: readonly string[], working: Working): MenuEntry[] => {
    const prims = keys.filter(key => key.startsWith('/') && key !== LAYER);
    return [
      {
        label: prims.length ? 'Look at It' : 'Look at All of It',
        icon: 'target',
        action: () => {
          working.frame(prims);
        },
      },
    ];
  },
  summary: parsed => {
    const { packed } = parsed;
    const files = packed.form === 'package' ? `, ${packed.entries.length} files` : '';
    return `${packed.prims.length} prims${files}, to look at`;
  },
};
