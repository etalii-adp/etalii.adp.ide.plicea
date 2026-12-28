/* The properties of a shot and of an interaction of the story of a scene. */
import {
  DOES,
  DOES_LABELS,
  type Does,
  type Interaction,
  type Shot,
  type StoryDocument,
  emptyStory,
  secondsOf,
  startOf,
  storyOf,
} from '../../../story/document';
import type { SceneKnown } from '../../../story/findings';
import {
  type PropRow,
  type PropSheet,
  type Sheets,
  choice,
  numbered,
  typed,
} from '../../../../../../../core/client/portal/tool/kit';
import { type Box, shown, typedNumber, why } from '../adapter';
import { drop } from '../../../../../../../core/platform/drop';
import { fieldsOf } from '../../../../../../../core/platform/fields';

export const STORYLINE = 'storyline';
export const STAGE_TIME = 'stage';

export interface Read {
  readonly doc: StoryDocument;
  readonly error?: string;
}
export type Doc = StoryDocument;

/* the document as the text the page passes around, and back */
export const textOf = (doc: Doc): string => JSON.stringify(doc);
/* The story a held document says. */
export function docOf(text: string): Doc {
  return storyOf(text.trim() ? (JSON.parse(text) as unknown) : emptyStory());
}
export const changed = (text: string, by: (doc: Doc) => void): string => {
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
/* what is known of a scene by its path */
export const sceneAt = (key: string): Known | undefined => scenes.get(key);
/* keeps what is known of a scene */
export const knowsScene = (key: string, value: Known): void => void scenes.set(key, value);
export const NONE: readonly string[] = [];

/* a change of the story, which says in the Problems why it cannot be made */
export function edit(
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
export function put(box: Box, text: string): void {
  const held = fieldsOf(box);
  for (const key of Object.keys(held)) {
    drop(held, key);
  }
  Object.assign(held, docOf(text));
}

export const last = (path: string): string => path.slice(path.lastIndexOf('/') + 1) || path;
export const seconds = (value: number): string => `${shown(value)} s`;

/* ---- the Properties ---- */

/* a prim of the scene: one of those the scene has where it was drawn, typed in otherwise */
export function primField(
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
/* Sets a property, or takes it away where nothing is given. */
export function setOrDrop<T extends object, K extends keyof T>(one: T, key: K, value: T[K] | undefined): void {
  if (value === undefined || value === '') {
    drop(one, key);
  } else {
    one[key] = value;
  }
}
/* The field of the name of an entry. */
export function named(
  part: 'shots' | 'interactions' | 'effects',
  id: string,
  name: string,
  sheets: Sheets<Box>,
): PropRow {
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

/* The properties of a shot. */
export function shotSheet(doc: Doc, shot: Shot, sheets: Sheets<Box>): PropSheet {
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
/* The properties of an interaction. */
export function interactionSheet(doc: Doc, one: Interaction, sheets: Sheets<Box>): PropSheet {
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
