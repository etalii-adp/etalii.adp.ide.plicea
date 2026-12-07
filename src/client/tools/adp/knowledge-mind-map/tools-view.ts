import { MindMap } from './tools-view.tsx';
import type { MindMapDocument } from './tools-document';
import { addChild, newNodeId, COLOUR_VALUE, colourCss, COLOURS, inherited, nodeAt, remove } from './tools-operations';
import { capability, host } from '../../../common/tool/host';
import { removes, typed, toolBy, type Tool } from '../../../common/tool/kit';

const named = (word: string): string => word[0].toUpperCase() + word.slice(1);

export { nodeAt };

/* what this tool needs of the page besides the core of the contract: a mind map can be shared with others (spec 102) */
const collaborate = capability('collaborate');

export const view: Tool = toolBy(() =>
  host.documents.editor<MindMapDocument>({
    View: shown =>
      MindMap({
        ...shown,
        together: {
          offer: () => collaborate.offer(shown.item),
          presence: () => collaborate.presence(shown.item),
          watch: changed => collaborate.watch(shown.item, changed),
          report: what => collaborate.report(shown.item, what),
          follow: id => collaborate.follow(shown.item, id),
        },
      }),
    empty: () => ({ root: { id: newNodeId(), text: 'Central topic' } }),
    offers: [{ title: 'Nodes', entries: [{ id: 'branch', label: 'Branch', icon: 'mindmap', colour: 'purple' }] }],
    /* a branch goes under the node that is marked, and under the central topic when none is */
    add: (doc, { picked }) => addChild(doc, picked || 'r'),
    sheet: (doc, path, sheets) => {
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
          host.documents.leads(node.link, sheets, (doc, link) => void (nodeAt(doc, path)!.link = link)),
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

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'diagram'] as const;

/* the small picture on the card of an item of it on a canvas */
export { Thumb as thumb } from './tools-view.tsx';
