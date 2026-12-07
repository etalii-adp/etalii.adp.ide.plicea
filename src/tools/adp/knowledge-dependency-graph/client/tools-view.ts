import { Dependencies, STATES } from './tools-view.tsx';
import type { DependencyDocument, DependencyState } from '../tools-document';
import { host } from '../../../../client/common/tool/host';
import { choice, removes, typed, type Choice, toolBy, type Tool } from '../../../../client/common/tool/kit';

export const view: Tool = toolBy(() =>
  host.documents.editor<DependencyDocument>({
    View: Dependencies,
    empty: () => ({ nodes: [], edges: [] }),
    offers: [{ title: 'Nodes', entries: [{ id: 'node', label: 'Node', icon: 'depgraph', colour: 'teal' }] }],
    /* a node that is added needs the one that is marked, so it goes under it */
    add: (doc, { picked }) => {
      const made = doc.nodes.push({ name: 'New node', state: 'todo' }) - 1;
      if (picked && doc.nodes[Number(picked)]) doc.edges.push([made, Number(picked)]);
      return String(made);
    },
    sheet: (doc, element, sheets) => {
      const at = Number(element);
      const node = doc.nodes[at];
      if (!node) return null;
      const { change, locked } = sheets;
      const named = (list: readonly number[]): Choice[] =>
        list.filter(other => doc.nodes[other]).map(other => [String(other), doc.nodes[other].name]);
      const needs = doc.edges.filter(edge => edge[0] === at).map(edge => edge[1]);
      const neededBy = doc.edges.filter(edge => edge[1] === at).map(edge => edge[0]);
      const others = doc.nodes.map((_, other) => other).filter(other => other !== at);
      return {
        icon: 'depgraph',
        title: node.name,
        subtitle: STATES[node.state ?? 'todo'].label,
        groups: [
          [
            'Node',
            [
              [
                'Name',
                typed(node.name, name => void change(doc => void (doc.nodes[at].name = name || 'Node')), locked),
              ],
              [
                'State',
                choice(
                  node.state ?? 'todo',
                  Object.entries(STATES).map(([state, shown]): Choice => [state, shown.label]),
                  state => void change(doc => void (doc.nodes[at].state = state as DependencyState)),
                  locked,
                ),
              ],
              [
                'Owner',
                typed(
                  node.owner ?? '',
                  owner => void change(doc => void (doc.nodes[at].owner = owner || undefined)),
                  locked,
                ),
              ],
              ['In', sheets.item.name],
            ],
          ],
          [
            'Dependencies',
            [
              [
                'Needs',
                {
                  many: named(needs),
                  options: named(others.filter(other => !needs.includes(other) && !neededBy.includes(other))),
                  add: other => void change(doc => void doc.edges.push([at, Number(other)])),
                  remove: other =>
                    void change(doc => {
                      doc.edges = doc.edges.filter(edge => !(edge[0] === at && edge[1] === Number(other)));
                    }),
                  lock: locked,
                },
              ],
              [
                'Needed by',
                named(neededBy)
                  .map(([, name]) => name)
                  .join(', ') || 'Nothing',
              ],
            ],
          ],
          host.documents.leads(node.link, sheets, (doc, link) => void (doc.nodes[at].link = link)),
          removes(
            'node',
            () =>
              void change(doc => {
                doc.nodes.splice(at, 1);
                /* what named the node no longer does, and what came after it is one place up */
                doc.edges = doc.edges
                  .filter(edge => edge[0] !== at && edge[1] !== at)
                  .map(edge => [edge[0] - (edge[0] > at ? 1 : 0), edge[1] - (edge[1] > at ? 1 : 0)]);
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

/* the small picture on the card of an item of it on a canvas */
export { Thumb as thumb } from './tools-view.tsx';
