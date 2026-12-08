import { CausalLoops, placeAt, WAYS } from './tools-view.tsx';
import type { CausalLoopDocument } from '../tools-document';
import {
  addLoop,
  addVariable,
  below,
  elementsOf,
  removeElements,
  removeLoop,
  removeVariable,
} from './tools-operations';
import { capability, host } from '../../../../client/common/tool/host';
import {
  choice,
  removes,
  typed,
  type Choice,
  type PropField,
  toolBy,
  type Tool,
} from '../../../../client/common/tool/kit';

type Link = CausalLoopDocument['links'][number];

/* what this tool needs of the page besides the core of the contract: a causal loop diagram can be shared with others
   (spec 102) */
const collaborate = capability('collaborate');

export const view: Tool = toolBy(() =>
  host.documents.editor<CausalLoopDocument>({
    View: shown =>
      CausalLoops({
        ...shown,
        together: {
          offer: () => collaborate.offer(shown.item),
          presence: () => collaborate.presence(shown.item),
          watch: changed => collaborate.watch(shown.item, changed),
          report: what => collaborate.report(shown.item, what),
          follow: id => collaborate.follow(shown.item, id),
        },
      }),
    empty: () => ({ variables: [], links: [], loops: [] }),
    offers: [
      {
        title: 'Causal loops',
        entries: [
          { id: 'variable', label: 'Variable', icon: 'causalloop', colour: 'red' },
          { id: 'R', label: 'Reinforcing loop', colour: 'orange', square: true },
          { id: 'B', label: 'Balancing loop', colour: 'teal', square: true },
        ],
      },
    ],
    ways: WAYS,
    /* several can be selected: everything by Select All, and Delete takes what is selected away */
    selection: { all: elementsOf, remove: removeElements },
    /* what is dropped goes where it was dropped; otherwise under everything there is */
    add: (doc, { entry, at }) => {
      const place = at ? placeAt(doc, at) : below(doc);
      return entry === 'variable' ? addVariable(doc, place) : addLoop(doc, entry === 'R' ? 'R' : 'B', place);
    },
    sheet: (doc, element, sheets) => {
      const [what, place] = element.split('.');
      const at = Number(place);
      const { change, locked } = sheets;
      if (what === 'l') {
        const link = doc.links[at];
        const [from, to] = link ? [doc.variables[link.from], doc.variables[link.to]] : [];
        return link && from && to
          ? {
              icon: 'relation',
              title: `${from.name} → ${to.name}`,
              subtitle: 'Cause',
              groups: [
                [
                  'Cause',
                  [
                    ['From', from.name],
                    ['To', to.name],
                    [
                      'Effect',
                      choice(
                        link.sign,
                        [
                          ['+', `Raises it: more ${from.name} makes more ${to.name}`],
                          ['-', `Lowers it: more ${from.name} makes less ${to.name}`],
                        ],
                        sign => void change(doc => void (doc.links[at].sign = sign === '-' ? '-' : '+')),
                        locked,
                      ),
                    ],
                    [
                      'Late',
                      {
                        field: link.delay ? 'true' : '',
                        tick: true,
                        lock: locked,
                        set: on => void change(doc => void (doc.links[at].delay = !!on || undefined)),
                      },
                    ],
                    ['In', sheets.item.name],
                  ],
                ],
                removes('cause', () => void change(doc => removeElements(doc, [element]), ''), locked),
              ],
            }
          : null;
      }
      if (what === 'o') {
        const loop = doc.loops[at];
        return loop
          ? {
              icon: 'causalloop',
              title: loop.name,
              subtitle: loop.type === 'R' ? 'Reinforcing loop' : 'Balancing loop',
              groups: [
                [
                  'Loop',
                  [
                    [
                      'Name',
                      typed(loop.name, name => void change(doc => void (doc.loops[at].name = name || 'Loop')), locked),
                    ],
                    [
                      'Type',
                      choice(
                        loop.type,
                        [
                          ['R', 'Reinforcing: it grows by itself'],
                          ['B', 'Balancing: it holds itself back'],
                        ],
                        type => void change(doc => void (doc.loops[at].type = type === 'R' ? 'R' : 'B')),
                        locked,
                      ),
                    ],
                    ['In', sheets.item.name],
                  ],
                ],
                removes('loop', () => void change(doc => removeLoop(doc, at), ''), locked),
              ],
            }
          : null;
      }
      const variable = doc.variables[at];
      if (!variable) return null;
      /* what this variable changes, in one direction: more of it makes more of those (+), or less (-) */
      const makes = (sign: Link['sign']): Choice[] =>
        doc.links
          .filter(link => link.from === at && link.sign === sign && doc.variables[link.to])
          .map(link => [String(link.to), doc.variables[link.to].name + (link.delay ? ', later' : '')]);
      const free = doc.variables
        .map((_, other) => other)
        .filter(other => other !== at && !doc.links.some(link => link.from === at && link.to === other))
        .map((other): Choice => [String(other), doc.variables[other].name]);
      const many = (sign: Link['sign']) => ({
        many: makes(sign),
        options: free,
        add: (other: string) => void change(doc => void doc.links.push({ from: at, to: Number(other), sign })),
        remove: (other: string) =>
          void change(doc => {
            doc.links = doc.links.filter(link => !(link.from === at && link.to === Number(other)));
          }),
        lock: locked,
      });
      const late = doc.links.filter(link => link.from === at);
      return {
        icon: 'causalloop',
        title: variable.name,
        subtitle: 'Variable',
        groups: [
          [
            'Variable',
            [
              [
                'Name',
                typed(
                  variable.name,
                  name => void change(doc => void (doc.variables[at].name = name || 'Variable')),
                  locked,
                ),
              ],
              ['In', sheets.item.name],
            ],
          ],
          [
            'Causes',
            [
              /* short, so that the Properties show the whole of each: more of the variable makes more, or less, of these */
              ['Raises', many('+')],
              ['Lowers', many('-')],
              [
                'It follows',
                doc.links
                  .filter(link => link.to === at && doc.variables[link.from])
                  .map(link => `${doc.variables[link.from].name} (${link.sign === '+' ? 'more' : 'less'})`)
                  .join(', ') || 'Nothing',
              ],
              ...late.map((link): [string, PropField] => [
                `Late: ${doc.variables[link.to]?.name ?? ''}`,
                {
                  field: link.delay ? 'true' : '',
                  tick: true,
                  lock: locked,
                  set: on =>
                    void change(doc => {
                      const found = doc.links.find(other => other.from === at && other.to === link.to);
                      if (found) found.delay = !!on || undefined;
                    }),
                },
              ]),
            ],
          ],
          host.documents.leads(variable.link, sheets, (doc, link) => void (doc.variables[at].link = link)),
          removes('variable', () => void change(doc => removeVariable(doc, at), ''), locked),
        ],
      };
    },
  }),
);
