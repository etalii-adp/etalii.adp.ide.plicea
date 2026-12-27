/* The canvas of the structure of a project, with its notes and its properties. */
import {
  type Choice,
  type DeepReadonly,
  type Item,
  type PropGroup,
  type PropSheet,
  type Sheets,
  type Tool,
  type ToolHost,
  choice,
  draw,
  inFull,
  removes,
  toolBy,
  typed,
} from '../../../../../core/client/common/tool/kit';
import {
  type Doc,
  type Drawn,
  WAYS,
  anchorChoices,
  documentOf,
  figureGroups,
  offersOf,
  put,
  typeGroups,
} from './opened';
import type { StructureElement } from '../document';
import {
  NOTE_COLOURS,
  allOf,
  attached,
  calledOf,
  changeNote,
  drawnAs,
  elementOf,
  moveElement,
  reconnect,
  relabel,
  relationOf,
  removeAll,
  resizeElement,
  turn,
} from '../operations';
import type { StructureLanguage } from '../language';
import { typesOf } from './types';
import { laidOut } from './layout';
import { h } from 'preact';
import { nonEmpty } from '../../../../../core/platform/present';

function noteGroups(host: ToolHost, sheets: Sheets<Doc>, one: DeepReadonly<StructureElement>): PropGroup[] {
  if (one.is !== 'note') {
    return [];
  }
  const shows = documentOf(host, one.of);
  const added = one.addedAt ? new Date(one.addedAt) : undefined;
  return [
    [
      'Note',
      [
        ['Added by', nonEmpty(one.author) ?? 'Unknown'],
        ['Added', added && !Number.isNaN(added.getTime()) ? inFull(added) : 'Unknown'],
        [
          'Colour',
          choice(
            one.colour,
            NOTE_COLOURS.map((name): Choice => [name, name.charAt(0).toUpperCase() + name.slice(1)]),
            colour =>
              void sheets.change(doc => {
                changeNote(doc, one.id, { colour });
              }),
            sheets.locked,
          ),
        ],
        ...(one.of
          ? ([
              ['Shows', shows?.name ?? 'A document that is gone'],
              ...(shows
                ? [
                    [
                      '',
                      {
                        action: 'Open document',
                        icon: 'doc',
                        run: () => {
                          host.shell.openDoc(shows);
                        },
                      },
                    ],
                  ]
                : []),
            ] as PropGroup[1])
          : ([
              [
                'Text',
                typed(
                  one.text,
                  text =>
                    void sheets.change(doc => {
                      changeNote(doc, one.id, { text });
                    }),
                  sheets.locked,
                  true,
                ),
              ],
            ] as PropGroup[1])),
      ],
    ],
  ];
}

const sheetOf =
  (language: StructureLanguage, host: ToolHost) =>
  (doc: DeepReadonly<Doc>, id: string, sheets: Sheets<Doc>): PropSheet | null => {
    const { change, locked, item } = sheets;
    const arrow = relationOf(doc, id);
    if (arrow) {
      const [from, to] = [elementOf(doc, arrow.from), elementOf(doc, arrow.to)];
      const attach = (which: 'from' | 'to', one: DeepReadonly<StructureElement>, now: string | undefined) =>
        choice(
          now ?? '',
          anchorChoices(one),
          anchor =>
            void change(d => {
              reconnect(d, id, which, { id: one.id, ...(anchor ? { anchor } : {}) });
            }),
          locked,
        );
      return {
        icon: 'relation',
        title: `${from ? calledOf(from) : 'Nothing'} → ${to ? calledOf(to) : 'Nothing'}`,
        subtitle: 'Relation',
        groups: [
          [
            'Relation',
            [
              [
                'Label',
                typed(
                  arrow.label ?? '',
                  label =>
                    void change(d => {
                      relabel(d, id, label);
                    }),
                  locked,
                ),
              ],
              ['From', from ? calledOf(from) : 'Nothing'],
              ...(from ? ([['Leaves at', attach('from', from, arrow.fromAnchor)]] as PropGroup[1]) : []),
              ['To', to ? calledOf(to) : 'Nothing'],
              ...(to ? ([['Arrives at', attach('to', to, arrow.toAnchor)]] as PropGroup[1]) : []),
            ],
          ],
          !locked && [
            'Change',
            [
              [
                '',
                {
                  action: 'Turn round',
                  icon: 'relation',
                  run: () =>
                    void change(d => {
                      turn(d, id);
                    }),
                },
              ],
            ],
          ],
          removes(
            'relation',
            () =>
              void change(d => {
                removeAll(d, [id]);
              }, ''),
            locked,
          ),
        ],
      };
    }
    const one = elementOf(doc, id);
    if (!one) {
      return null;
    }
    const type = one.is === 'type' ? typesOf(host, item).of(one.type, one.file) : undefined;
    const size = (key: 'width' | 'height') =>
      typed(
        String(one[key]),
        text => {
          const value = Number(text);
          if (text.trim() && Number.isFinite(value)) {
            void change(d => {
              resizeElement(d, id, key === 'width' ? value : one.width, key === 'height' ? value : one.height);
            });
          }
        },
        locked,
      );
    const place = (key: 'x' | 'y') =>
      typed(
        String(one[key]),
        text => {
          const value = Number(text);
          if (text.trim() && Number.isFinite(value)) {
            void change(d => {
              moveElement(d, id, key === 'x' ? value - one.x : 0, key === 'y' ? value - one.y : 0);
            });
          }
        },
        locked,
      );
    const going = attached(doc, id).length;
    const word = one.is === 'type' ? 'from canvas' : one.is === 'note' ? 'note' : 'shape';
    return {
      icon: one.is === 'note' ? 'note' : 'canvas',
      ...(one.is === 'note' ? { colour: one.colour } : {}),
      title: one.is === 'note' && one.of ? (documentOf(host, one.of)?.name ?? 'Note') : calledOf(one),
      subtitle:
        one.is === 'type'
          ? `${language.name} ${type?.form ?? one.form}`
          : one.is === 'note'
            ? 'Note'
            : drawnAs(one).name,
      groups: [
        ...(one.is === 'type' ? typeGroups(language, host, sheets, one, type) : []),
        ...(one.is === 'figure' ? figureGroups(sheets, one) : []),
        ...noteGroups(host, sheets, one),
        [
          'Placement',
          [
            ['X', place('x')],
            ['Y', place('y')],
            ['Width', size('width')],
            ['Height', size('height')],
          ],
        ],
        removes(
          going
            ? `${word}${one.is === 'type' ? ', with' : ' and'} its ${going === 1 ? 'relation' : `${going} relations`}`
            : word,
          () =>
            void change(d => {
              removeAll(d, [id]);
            }, ''),
          locked,
        ),
      ],
    };
  };

/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
export const viewWith = (language: StructureLanguage, drawn: Drawn): Tool =>
  toolBy(host =>
    host.shell.editor<Doc>({
      View: given =>
        drawn.Structure({
          ...given,
          language,
          together: {
            offer: () => host.collaboration.offer(given.item),
            presence: () => host.collaboration.presence(given.item),
            watch: changed => host.collaboration.watch(given.item, changed),
            report: what => {
              host.collaboration.report(given.item, what);
            },
            follow: id => {
              host.collaboration.follow(given.item, id);
            },
          },
        }),
      empty: () => ({ elements: [], relations: [] }),
      onto: 'the canvas',
      offers: offersOf(language, host, drawn),
      search: 'Search types and patterns',
      ways: WAYS,
      selection: { all: allOf, remove: removeAll },
      add: (doc, { entry, at, picked, item }) => {
        const moved = laidOut(doc).moved;
        return put(host, doc, item, entry, at && { x: at.x - moved.x, y: at.y - moved.y }, picked);
      },
      sheet: sheetOf(language, host),
    }),
  );

/* The canvas of a project, as the project's button Canvas shows it: the canvas in the folder of the project itself, or
   else the first one below it; and where the project has none, how one is made. */
export const ofProjectWith = (language: StructureLanguage, view: Tool, { Start }: Drawn): Tool => {
  const canvasOf = (host: ToolHost, project: Item): Item | undefined => {
    const own = project.children?.find(one => one.kind === language.kind);
    return (
      own ??
      host.hierarchy.ofKind(language.kind).find(one => {
        for (let at = one.parent; at; at = at.parent) {
          if (at.id === project.id) {
            return true;
          }
        }
        return false;
      })
    );
  };
  return (area, project, host) => {
    const canvas = canvasOf(host, project);
    if (canvas) {
      view(area, canvas, host);
      return;
    }
    const locked = !!host.hierarchy.lockedWhy(project);
    draw(
      area,
      h(Start, {
        higher: host.shell.higher(project),
        create: locked
          ? null
          : () => {
              void host.hierarchy.act(host.hierarchy.add(project, language.kind)).then(() => {
                host.shell.redraw({ view: true });
              });
            },
      }),
    );
  };
};
