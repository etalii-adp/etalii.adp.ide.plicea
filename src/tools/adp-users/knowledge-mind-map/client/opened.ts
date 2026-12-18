import { MindMap } from './opened.tsx';
import type { MindMapDocument } from '../document';
import {
  addChild,
  addNote,
  changeNote,
  COLOUR_VALUE,
  colourCss,
  COLOURS,
  inherited,
  isTextMode,
  mapMode,
  MODE_LABELS,
  newNodeId,
  NOTE_COLOURS,
  nodeAt,
  noteOf,
  remove,
  removeNote,
  setMapMode,
  setMode,
  TEXT_MODES,
} from './operations';
import { noteMark, noteMarked } from './notes';
import { laidOut } from './opened.tsx';
import { inFull, removes, typed, toolBy, type Tool } from '../../../../core/client/common/tool/kit';

const named = (word: string): string => word[0].toUpperCase() + word.slice(1);

export { nodeAt };

export const view: Tool = toolBy(host =>
  host.shell.editor<MindMapDocument>({
    View: shown =>
      MindMap({
        ...shown,
        together: {
          offer: () => host.collaboration.offer(shown.item),
          presence: () => host.collaboration.presence(shown.item),
          watch: changed => host.collaboration.watch(shown.item, changed),
          report: what => host.collaboration.report(shown.item, what),
          follow: id => host.collaboration.follow(shown.item, id),
        },
      }),
    empty: () => ({ root: { id: newNodeId(), text: 'Central topic' } }),
    offers: [
      {
        title: 'Nodes',
        entries: [
          { id: 'branch', label: 'Branch', icon: 'mindmap', colour: 'purple' },
          { id: 'note', label: 'Note', icon: 'note', colour: 'yellow' },
        ],
      },
    ],
    /* A branch goes under the node that is marked, and under the central topic when none is; a note goes where it was
       dropped, or beside the central topic, and is marked. */
    add: (doc, { entry, at, picked }) => {
      if (entry !== 'note') return addChild(doc, nodeAt(doc, picked) ? picked : 'r');
      const origin = laidOut(doc).origin;
      const place = at ? { x: at.x - origin.x, y: at.y - origin.y } : { x: 40, y: 60 };
      return noteMark(addNote(doc, place, { author: host.shell.me() }));
    },
    sheet: (doc, path, sheets) => {
      const marked = noteMarked(path);
      if (marked) {
        const note = noteOf(doc, marked);
        if (!note) return null;
        const { change, locked } = sheets;
        const added = note.addedAt ? new Date(note.addedAt) : undefined;
        return {
          icon: 'note',
          colour: note.colour,
          title: 'Note',
          subtitle: 'On ' + sheets.item.name,
          groups: [
            [
              'Note',
              [
                ['Added by', note.author || 'Unknown'],
                ['Added', added && !Number.isNaN(added.getTime()) ? inFull(added) : 'Unknown'],
                [
                  'Colour',
                  {
                    swatch: note.colour,
                    swatches: NOTE_COLOURS.map(name => [name, named(name), colourCss(name)] as const),
                    set: colour => void change(doc => changeNote(doc, marked, { colour })),
                    lock: locked,
                  },
                ],
              ],
            ],
            [
              'Text',
              [
                ['Text', typed(note.text, text => void change(doc => changeNote(doc, marked, { text })), locked, true)],
                ['Stored as', 'Markdown, in the mind map'],
              ],
            ],
            [
              'Layout',
              [
                ['Position', `${Math.round(note.x)}, ${Math.round(note.y)} from the central topic`],
                ['Size', `${Math.round(note.width)} × ${Math.round(note.height)}`],
              ],
            ],
            removes('note', () => void change(doc => removeNote(doc, marked), ''), locked),
          ],
        };
      }
      const node = nodeAt(doc, path);
      if (!node) return null;
      const { change, locked } = sheets;
      const places = path.split('.');
      const depth = places.length - 1;
      return {
        icon: 'mindmap',
        title: node.text,
        subtitle: depth ? (depth === 1 ? 'Main branch' : 'Branch') : 'Central topic',
        groups: [
          [
            'Node',
            [
              [
                'Text',
                typed(node.text, text => void change(doc => void (nodeAt(doc, path)!.text = text || 'Branch')), locked),
              ],
              ['In', sheets.item.name],
              ['Branches', String(node.children?.length ?? 0) + (node.folded ? ', folded' : '')],
              /* how its text shows: in the map's mode, or in one of its own */
              [
                'Text mode',
                {
                  field: node.mode ?? '',
                  options: [
                    ['', `As the map (${MODE_LABELS[mapMode(doc)]})`],
                    ...TEXT_MODES.map(mode => [mode, MODE_LABELS[mode]] as const),
                  ],
                  set: value => void change(doc => void setMode(doc, path, isTextMode(value) ? value : undefined)),
                  lock: locked,
                },
              ],
            ],
          ],
          /* the mode of the map, which every node without one of its own shows its text in */
          !depth && [
            'Map',
            [
              [
                'Text mode of nodes',
                {
                  field: mapMode(doc),
                  options: TEXT_MODES.map(mode => [mode, MODE_LABELS[mode]] as const),
                  set: value => void change(doc => void (isTextMode(value) && setMapMode(doc, value))),
                  lock: locked,
                },
              ],
              ['Notes', String(doc.notes?.length ?? 0)],
            ],
          ],
          [
            'Note',
            [
              [
                'Note',
                typed(
                  node.note ?? '',
                  note => void change(doc => void (nodeAt(doc, path)!.note = note || undefined)),
                  locked,
                  true,
                ),
              ],
            ],
          ],
          /* the colour of a branch, picked as every colour is in the Properties: the palette, or a value */
          !!depth && [
            'Colour',
            [
              [
                'Colour',
                {
                  swatch: node.colour ?? '',
                  swatches: [
                    ['', `Automatic (${named(inherited(doc, path))})`, colourCss(inherited(doc, path))] as const,
                    ...COLOURS.map(name => [name, named(name), colourCss(name)] as const),
                  ],
                  set: value => void change(doc => void (nodeAt(doc, path)!.colour = value || undefined)),
                  lock: locked,
                },
              ],
              [
                'Colour value',
                typed(
                  node.colour && COLOUR_VALUE.test(node.colour) ? node.colour : '',
                  value => {
                    const colour = value.trim().toLowerCase();
                    if (!colour || COLOUR_VALUE.test(colour))
                      void change(doc => void (nodeAt(doc, path)!.colour = colour || undefined));
                  },
                  locked,
                ),
              ],
            ],
          ],
          host.properties.leads(node.link, sheets, (doc, link) => void (nodeAt(doc, path)!.link = link)),
          /* the central topic stays: a mind map is around one */
          !!depth &&
            removes(
              'branch',
              () => {
                let next = '';
                void change(
                  doc => void (next = remove(doc, path)),
                  () => next,
                );
              },
              locked,
            ),
        ],
      };
    },
  }),
);
