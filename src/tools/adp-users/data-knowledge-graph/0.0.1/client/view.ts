import { followElements } from './follow';
import type { ToolHost, Item } from '../../../../../core/client/common/tool/kit';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import {
  type Shown,
  choice,
  free,
  removes,
  typed,
  type PropGroup,
  toolBy,
  type Tool,
  type DeepReadonly,
} from '../../../../../core/client/common/tool/kit';
import type { VNode } from 'preact';
import type { KnowledgeGraphDocument, GraphNode, GraphValue } from '../document';
import { nodeSheet } from './shared';
import { COLOURS, removeType, renameRelation, renameType } from './operations';
import { newShortGuidBeside } from '../../../../../core/platform/ids';
import { useState, useEffect } from 'preact/hooks';
import { nth } from '../../../../../core/platform/present';

/* the tool, drawn with the components of its template (view.tsx), which hands them in */
export const viewWith = ({ Manage }: { Manage: (props: Shown<KnowledgeGraphDocument>) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<KnowledgeGraphDocument>({
      View: Manage,
      empty: () => ({ types: [], relations: [], nodes: [], edges: [] }),
      follow: followElements,
      onto: 'the knowledge graph',
      offers: [
        { title: 'Graph', entries: [{ id: 'node', label: 'Node', icon: 'network', colour: 'purple' }] },
        {
          title: 'Types',
          entries: [
            { id: 'type', label: 'Node type', icon: 'shapes', colour: 'purple' },
            { id: 'relation', label: 'Relation type', icon: 'link', colour: 'purple' },
          ],
        },
      ],
      /* a node that is added is of the type of what is marked: a node, or a type */
      add: (doc, { entry, picked }) => {
        if (entry === 'type') {
          const name = free(
            'New type',
            doc.types.map(type => type.name),
          );
          return `t.${doc.types.push({ name, colour: nth(COLOURS, doc.types.length % COLOURS.length), properties: [] }) - 1}`;
        }
        if (entry === 'relation') {
          if (!doc.types.length) {
            doc.types.push({ name: 'Thing', colour: nth(COLOURS, 0), properties: [] });
          }
          const name = free(
            'relatesTo',
            doc.relations.map(relation => relation.name),
          );
          return `r.${doc.relations.push({ name, from: nth(doc.types, 0).name, to: nth(doc.types, 0).name }) - 1}`;
        }
        const type = picked.startsWith('n.')
          ? doc.nodes.find(node => node.id === picked.slice(2))?.type
          : picked.startsWith('t.')
            ? doc.types[Number(picked.slice(2))]?.name
            : undefined;
        return addNode(doc, type);
      },
      sheet: (doc, element, sheets) => {
        const { change, locked } = sheets;
        const what = element.slice(0, 1);
        const at = Number(element.slice(2));
        if (what === 'n') {
          return nodeSheet(doc, element.slice(2), sheets);
        }
        if (what === 'e') {
          const edge = doc.edges[at];
          if (!edge) {
            return null;
          }
          const nameOf = (id: string): string => doc.nodes.find(node => node.id === id)?.name ?? id;
          return {
            icon: 'link',
            title: `${nameOf(edge[0])} ${edge[1]} ${nameOf(edge[2])}`,
            subtitle: 'Relation',
            groups: [
              [
                'Relation',
                [
                  ['From', nameOf(edge[0])],
                  ['Relation', edge[1]],
                  ['To', nameOf(edge[2])],
                ],
              ],
              removes('relation', () => void change(doc => void doc.edges.splice(at, 1), ''), locked),
            ],
          };
        }
        if (what === 't') {
          const type = doc.types[at];
          if (!type) {
            return null;
          }
          const used = doc.nodes.some(node => node.type === type.name);
          const group: PropGroup = [
            'Node type',
            [
              [
                'Name',
                typed(
                  type.name,
                  to =>
                    void change(doc => {
                      const name = to.trim();
                      if (name && !doc.types.some(one => one.name === name)) {
                        renameType(doc, at, name);
                      }
                    }),
                  locked,
                ),
              ],
              [
                'Colour',
                choice(
                  type.colour,
                  COLOURS,
                  colour => void change(doc => void (nth(doc.types, at).colour = colour)),
                  locked,
                ),
              ],
              [
                'Properties',
                typed(
                  type.properties.join(', '),
                  text =>
                    void change(doc => {
                      nth(doc.types, at).properties = [...new Set(text.split(',').map(one => one.trim()))].filter(
                        Boolean,
                      );
                    }),
                  locked,
                ),
              ],
              ['Nodes', String(doc.nodes.filter(node => node.type === type.name).length)],
            ],
          ];
          return {
            icon: 'shapes',
            colour: type.colour,
            title: type.name,
            subtitle: 'Node type',
            groups: [
              group,
              host.properties.leads(type.link, sheets, (doc, link) => void (nth(doc.types, at).link = link)),
              /* a type that nodes are of stays */
              !used &&
                removes(
                  'node type',
                  () =>
                    void change(doc => {
                      removeType(doc, at);
                    }, ''),
                  locked,
                ),
            ],
          };
        }
        const relation = doc.relations[at];
        if (what !== 'r' || !relation) {
          return null;
        }
        const used = doc.edges.some(edge => edge[1] === relation.name);
        const types = doc.types.map(type => type.name);
        return {
          icon: 'link',
          title: relation.name,
          subtitle: 'Relation type',
          groups: [
            [
              'Relation type',
              [
                [
                  'Name',
                  typed(
                    relation.name,
                    to =>
                      void change(doc => {
                        const name = to.trim().replace(/\s+/g, '');
                        if (name && !doc.relations.some(one => one.name === name)) {
                          renameRelation(doc, at, name);
                        }
                      }),
                    locked,
                  ),
                ],
                [
                  'From',
                  choice(
                    relation.from,
                    types,
                    from => void change(doc => void (nth(doc.relations, at).from = from)),
                    locked || used,
                  ),
                ],
                [
                  'To',
                  choice(
                    relation.to,
                    types,
                    to => void change(doc => void (nth(doc.relations, at).to = to)),
                    locked || used,
                  ),
                ],
                ['Relations', String(doc.edges.filter(edge => edge[1] === relation.name).length)],
              ],
            ],
            !used && removes('relation type', () => void change(doc => void doc.relations.splice(at, 1), ''), locked),
          ],
        };
      },
    }),
  );

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'canvas', 'table'] as const;

export type Doc = DeepReadonly<KnowledgeGraphDocument>;

export type Shows = 'nodes' | 'relations' | 'types';

export const TABS: ReadonlyArray<readonly [Shows, string]> = [
  ['nodes', 'Nodes'],
  ['relations', 'Relations'],
  ['types', 'Types'],
];

/* Adds a node of a type to a graph and says what it is called as an element. A graph without types gets one first. */
export function addNode(doc: KnowledgeGraphDocument, type?: string): string {
  if (!doc.types.length) {
    doc.types.push({ name: 'Thing', colour: nth(COLOURS, 0), properties: [] });
  }
  const of = doc.types.find(one => one.name === type) ?? nth(doc.types, 0);
  /* a new id: a ShortGuid, as every id (src/core/platform/ids.ts) */
  const id = newShortGuidBeside(doc.nodes.map(node => node.id));
  doc.nodes.push({
    id,
    type: of.name,
    name: free(
      `New ${of.name.toLowerCase()}`,
      doc.nodes.map(node => node.name),
    ),
  });
  return `n.${id}`;
}

/* what a node says for a property, as a text */
export const said = (node: DeepReadonly<GraphNode>, property: string): GraphValue | '' => node.values?.[property] ?? '';

/* what Named shows and what its events do, worked out before it is drawn */
export function useNamed({ doc, id }: { doc: Doc; id: string }): {
  node: DeepReadonly<GraphNode> | undefined;
  doc: Doc;
  id: string;
} {
  const node = doc.nodes.find(one => one.id === id);
  return { node, doc, id };
}

/* what Manage is drawn with (useManage) */
export type DrawnManage =
  | {
      stop: 0;
    }
  | {
      stop: 1;
      host: ToolHost;
      doc: Doc;
      named: (link: string | undefined) => Item | undefined;
      open: (item: Item, element?: string) => void;
      locked: boolean;
      tab: Shows;
      show: Dispatch<StateUpdater<Shows>>;
      onlyType: Dispatch<StateUpdater<string>>;
      relation: string;
      onlyRelation: Dispatch<StateUpdater<string>>;
      search: string;
      find: Dispatch<StateUpdater<string>>;
      add: (type: string | undefined) => void;
      typeOf:
        | {
            readonly name: string;
            readonly colour: string;
            readonly properties: readonly string[];
            readonly link?: string | undefined;
          }
        | undefined;
      nodes: Array<DeepReadonly<GraphNode>>;
      edges: Array<{ edge: readonly [string, string, string]; i: number }>;
      row: (element: string) => { class: string; 'data-el': string; onClick: () => void };
    };

/* what Manage shows and what its events do, worked out before it is drawn; ${tag} says which of its returns it reached */
export function useManage(shown: Shown<KnowledgeGraphDocument>): DrawnManage {
  const { host, doc, picked, pick, named, open, locked, change } = shown;
  const [tab, show] = useState<Shows>('nodes');
  const [type, onlyType] = useState('');
  const [relation, onlyRelation] = useState('');
  const [search, find] = useState('');
  /* what was marked from elsewhere, as by the Toolbox, shows in the table it is in */
  useEffect(() => {
    if (picked.startsWith('n.')) {
      show('nodes');
    } else if (picked.startsWith('e.')) {
      show('relations');
    } else if (picked) {
      show('types');
    }
  }, [picked]);
  if (!doc) {
    return { stop: 0 as const };
  }
  /* adds a node of a type and marks it */
  const add = (type: string | undefined): void => {
    let made = '';
    void change(
      doc => {
        made = addNode(doc, type);
      },
      () => made,
    );
  };
  const looked = search.trim().toLowerCase();
  const has = (...texts: Array<GraphValue | ''>): boolean =>
    !looked || texts.some(text => String(text).toLowerCase().includes(looked));
  const nameOf = (id: string): string => doc.nodes.find(node => node.id === id)?.name ?? id;
  const typeOf = doc.types.find(one => one.name === type);
  const nodes = doc.nodes.filter(
    node => (!typeOf || node.type === typeOf.name) && has(node.name, node.type, ...Object.values(node.values ?? {})),
  );
  const edges = doc.edges
    .map((edge, i) => ({ edge, i }))
    .filter(({ edge: [from, name, to] }) => (!relation || name === relation) && has(nameOf(from), name, nameOf(to)));
  const row = (element: string): { class: string; 'data-el': string; onClick: () => void } => ({
    class: 'clk' + (picked === element ? ' on' : ''),
    'data-el': element,
    onClick: () => {
      pick(element);
    },
  });
  return {
    stop: 1 as const,
    host,
    doc,
    named,
    open,
    locked,
    tab,
    show,
    onlyType,
    relation,
    onlyRelation,
    search,
    find,
    add,
    typeOf,
    nodes,
    edges,
    row,
  };
}
