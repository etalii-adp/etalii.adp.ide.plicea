/* The properties of an effect and of the story itself, and what can be added to it. */
import {
  type Doc,
  NONE,
  type Read,
  STORYLINE,
  docOf,
  edit,
  named,
  primField,
  sceneAt,
  seconds,
  setOrDrop,
  textOf,
} from './story-sheets';
import {
  EFFECTS,
  EFFECT_LABELS,
  type Effect,
  type EffectKind,
  type Shot,
  addEffect,
  addInteraction,
  addShot,
  keyed,
  lengthOf,
  moveShot,
  removeEntries,
  startOf,
} from '../../../story/document';
import {
  type MenuEntry,
  type PropRow,
  type PropSheet,
  type Sheets,
  choice,
  numbered,
  typed,
} from '../../../../../../../core/client/portal/tool/kit';
import { type Box, type Working, shown, typedNumber } from '../adapter';

/* The properties of an effect. */
export function effectSheet(doc: Doc, one: Effect, sheets: Sheets<Box>): PropSheet {
  const { locked } = sheets;
  const known = sceneAt(doc.scene);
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
/* The properties of the story as a whole. */
export function storySheet(doc: Doc, sheets: Sheets<Box>): PropSheet {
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
const firstPrim = (doc: Doc): string => sceneAt(doc.scene)?.paths[0] ?? '';
/* Adds an entry of the Toolbox to the story, and says its key. */
export function add(text: string, entry: string, picked: readonly string[]): { text: string; keys: readonly string[] } {
  const doc = docOf(text);
  const made = ADDS[entry]?.(doc, picked);
  return { text: textOf(doc), keys: made ? [made] : [] };
}

/* ---- the menu ---- */

/* The entries of the context menu of a story: what can be added at what is chosen, and what can be done with it. */
export function menu(_text: string, read: Read, keys: readonly string[], working: Working): MenuEntry[] {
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
