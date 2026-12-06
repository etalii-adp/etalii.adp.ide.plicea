import { CausalLoops, placeAt } from './tools-view.tsx';
import type { CausalLoopDocument } from './tools-document';
import { host } from '../../../common/tool/host';
import { choice, removes, typed, type Choice, type PropField, toolBy, type Tool } from '../../../common/tool/kit';

type Link = CausalLoopDocument['links'][number];

export const view: Tool = toolBy(() =>
  host.documents.editor<CausalLoopDocument>({
    View: CausalLoops,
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
    /* what is dropped goes where it was dropped; otherwise under everything there is */
    add: (doc, { entry, at }) => {
      const place = at
        ? placeAt(doc, at)
        : {
            x: 0,
            y: Math.max(-60, ...doc.variables.map(variable => variable.y), ...doc.loops.map(loop => loop.y)) + 70,
          };
      if (entry === 'variable') return `v.${doc.variables.push({ name: 'New variable', ...place }) - 1}`;
      return `o.${doc.loops.push({ name: entry === 'R' ? 'Reinforcing' : 'Balancing', type: entry === 'R' ? 'R' : 'B', ...place }) - 1}`;
    },
    sheet: (doc, element, sheets) => {
      const [what, place] = element.split('.');
      const at = Number(place);
      const { change, locked } = sheets;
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
                removes('loop', () => void change(doc => void doc.loops.splice(at, 1), ''), locked),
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
          removes(
            'variable',
            () =>
              void change(doc => {
                doc.variables.splice(at, 1);
                doc.links = doc.links
                  .filter(link => link.from !== at && link.to !== at)
                  .map(link => ({
                    ...link,
                    from: link.from - (link.from > at ? 1 : 0),
                    to: link.to - (link.to > at ? 1 : 0),
                  }));
              }, ''),
            locked,
          ),
        ],
      };
    },
  }),
);

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'diagram'] as const;
