/* What the tools of a knowledge graph share in how they read it: the sheet of a node, the graph a view or a query is
   in, and what a query finds in it, for the knowledge graph and for the tools made of it (its views and queries). How
   a part of a graph is drawn, the language it is asked in and where its nodes stand are the tool library-graph-query's
   (library-graph-query/client/plane.tsx, query.ts, layout.ts). */
import { h, type VNode } from 'preact';
import {
  choice,
  removes,
  typed,
  Waiting,
  type Choice,
  type DeepReadonly,
  type Item,
  type PropSheet,
  type Sheets,
  type ToolHost,
} from '../../../../../core/client/portal/tool/kit';
import type { GraphValue, KnowledgeGraphDocument } from '../document';
import { kind } from '../tool';
import { removeNode } from '../format/operations';
import { ask, loaded, ready, type Found } from '../../../../libraries/library-graph-query/0.0.1/public';
import { present } from '../../../../../core/platform/present';
import { drop } from '../../../../../core/platform/drop';

type Graph = DeepReadonly<KnowledgeGraphDocument>;
type Doc = Graph;

/* what was typed for a property: a number where it reads as one, and nothing for nothing */
const valueOf = (text: string): GraphValue | undefined =>
  text.trim() === '' ? undefined : Number.isFinite(Number(text)) ? Number(text) : text.trim();

/* the sheet of a node: what it says of itself, and what it is related to */
export function nodeSheet(
  doc: Doc,
  id: string,
  sheets: Sheets<KnowledgeGraphDocument>,
  icon = 'network',
): PropSheet | null {
  const node = doc.nodes.find(one => one.id === id);
  if (!node) {
    return null;
  }
  const { change, locked } = sheets;
  const type = doc.types.find(one => one.name === node.type);
  const mine = (doc: KnowledgeGraphDocument) =>
    present(
      doc.nodes.find(one => one.id === id),
      'doc.nodes.find(one => one.id === id)',
    );
  const nameOf = (other: string): string => doc.nodes.find(one => one.id === other)?.name ?? other;
  const out = doc.edges.filter(edge => edge[0] === id);
  /* what the node can lead to: every node a relation of its type leads to, that it does not lead to yet */
  const can = doc.relations
    .filter(relation => relation.from === node.type)
    .flatMap(relation =>
      doc.nodes
        .filter(other => other.type === relation.to && other.id !== id)
        .filter(other => !out.some(edge => edge[1] === relation.name && edge[2] === other.id))
        .map((other): Choice => [`${relation.name}>${other.id}`, `${relation.name}: ${other.name}`]),
    );
  return {
    icon,
    colour: type?.colour,
    title: node.name,
    subtitle: node.type,
    groups: [
      [
        'Node',
        [
          ['Name', typed(node.name, name => void change(doc => void (mine(doc).name = name || 'Node')), locked)],
          [
            'Type',
            choice(
              node.type,
              doc.types.map(one => one.name),
              to => void change(doc => void (mine(doc).type = to)),
              locked,
            ),
          ],
          ['Id', node.id],
        ],
      ],
      !!type?.properties.length && [
        'Properties',
        type.properties.map(property => [
          property,
          typed(
            String(node.values?.[property] ?? ''),
            text =>
              void change(doc => {
                const values = (mine(doc).values ??= {});
                const value = valueOf(text);
                if (value === undefined) {
                  drop(values, property);
                } else {
                  values[property] = value;
                }
              }),
            locked,
          ),
        ]),
      ],
      [
        'Relations',
        [
          [
            'Leads to',
            {
              many: out.map((edge): Choice => [`${edge[1]}>${edge[2]}`, `${edge[1]}: ${nameOf(edge[2])}`]),
              options: can,
              add: to =>
                void change(doc => {
                  const [relation, other] = to.split('>');
                  if (relation && other) {
                    doc.edges.push([id, relation, other]);
                  }
                }),
              remove: to =>
                void change(doc => {
                  doc.edges = doc.edges.filter(edge => !(edge[0] === id && `${edge[1]}>${edge[2]}` === to));
                }),
              lock: locked,
            },
          ],
          [
            'Comes from',
            doc.edges
              .filter(edge => edge[2] === id)
              .map(edge => `${nameOf(edge[0])} (${edge[1]})`)
              .join(', ') || 'Nothing',
          ],
        ],
      ],
      removes(
        'node',
        () =>
          void change(doc => {
            removeNode(doc, id);
          }, ''),
        locked,
      ),
    ],
  };
}

/* The knowledge graph an item is in, with its document: undefined while that is on its way, and null for an item that
   is in none. */
export function graphOf(host: ToolHost, item: Item): { holder: Item; graph: Graph } | null | undefined {
  const holder = item.parent;
  if (!holder || holder.kind !== kind.name) {
    return null;
  }
  const graph = host.hierarchy.doc<KnowledgeGraphDocument>(holder);
  if (graph === undefined) {
    return undefined;
  }
  return { holder, graph: graph ?? { types: [], relations: [], nodes: [], edges: [] } };
}

/* What a text finds in the graph an item is in, for a template to draw: waits says what shows while the graph or the
   language is on its way, and the tool is drawn again once they are there. */
export function asked(
  host: ToolHost,
  item: Item,
  text: string,
): { waits: VNode } | { graph: Graph | null; holder?: Item; found: Found | { error: string } | null } {
  const of = graphOf(host, item);
  if (of === undefined || !ready()) {
    if (!ready()) {
      void loaded().then(() => {
        host.shell.redraw();
      });
    }
    return { waits: h(Waiting, { key: item.id }) as VNode };
  }
  if (!of) {
    return { graph: null, found: null };
  }
  return { graph: of.graph, holder: of.holder, found: text.trim() ? ask(of.graph, text) : null };
}

/* the sheet of a node of the graph an item is in, as something to read: the graph itself is where it is changed */
export function readSheet(host: ToolHost, item: Item, id: string): PropSheet | null {
  const of = graphOf(host, item);
  if (!of) {
    return null;
  }
  return nodeSheet(of.graph, id, {
    host,
    item: of.holder,
    named: () => undefined,
    change: () => Promise.resolve(),
    locked: true,
  });
}
