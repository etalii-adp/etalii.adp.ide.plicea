/* What the designer of a knowledge graph looks like: its nodes, its relations and its types as tables, which of them
   shows chosen beside the breadcrumbs, and over a table what it is kept to. A row that is clicked shows in the
   Properties, which change it. */
import type { VNode } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { ico } from '../../../common/icons.tsx';
import type { DeepReadonly } from '../../../common/ide/types';
import type { Shown } from '../../../common/ide/tools/shared';
import { Leads, Search, Side } from '../../../common/ide/tools/shared.tsx';
import type { GraphNode, GraphValue, KnowledgeGraphDocument } from './tools-document';
import { colourOf } from '../../../common/ide/tools/graph.tsx';

type Doc = DeepReadonly<KnowledgeGraphDocument>;
type Tab = 'nodes' | 'relations' | 'types';
const TABS: readonly (readonly [Tab, string])[] = [
  ['nodes', 'Nodes'],
  ['relations', 'Relations'],
  ['types', 'Types'],
];
/* the colours the types of a graph get by turns */
export const COLOURS = ['blue', 'green', 'orange', 'purple', 'teal', 'yellow', 'red'];

/* a name nothing of a list has yet: the name itself, or with a number after it */
export const free = (name: string, taken: readonly string[]): string => {
  let made = name;
  for (let i = 2; taken.includes(made); i++) made = `${name} ${i}`;
  return made;
};
/* Adds a node of a type to a graph and says what it is called as an element. A graph without types gets one first. */
export function addNode(doc: KnowledgeGraphDocument, type?: string): string {
  if (!doc.types.length) doc.types.push({ name: 'Thing', colour: COLOURS[0], properties: [] });
  const of = doc.types.find(one => one.name === type) ?? doc.types[0];
  const ids = doc.nodes.map(node => node.id);
  let number = doc.nodes.length + 1;
  while (ids.includes(`n${number}`)) number++;
  doc.nodes.push({
    id: `n${number}`,
    type: of.name,
    name: free(
      `New ${of.name.toLowerCase()}`,
      doc.nodes.map(node => node.name),
    ),
  });
  return `n.n${number}`;
}
/* what a node says for a property, as a text */
const said = (node: DeepReadonly<GraphNode>, property: string): GraphValue | '' => node.values?.[property] ?? '';

/* a node as a table names it: the colour of its type, and its name */
const Named = ({ doc, id }: { doc: Doc; id: string }): VNode => {
  const node = doc.nodes.find(one => one.id === id);
  return (
    <>
      <span class={'sq c-' + colourOf(doc.types, node?.type ?? '')}></span>
      {node?.name ?? id}
    </>
  );
};
/* what a table is kept to, over it: everything, or one of a list */
const Kept = ({
  all,
  list,
  to,
  keep,
}: {
  all: string;
  list: readonly { name: string; colour?: string }[];
  to: string;
  keep: (to: string) => void;
}): VNode => (
  <div class="tb km-views kg-kinds">
    {[{ name: '', colour: undefined }, ...list].map(one => (
      <button
        key={one.name}
        class={'km-view' + (one.name === to ? ' on' : '')}
        data-keep={one.name}
        onClick={() => keep(one.name)}
      >
        {one.colour ? <span class={'sq c-' + one.colour}></span> : ''}
        {one.name || all}
      </button>
    ))}
  </div>
);

export const Manage = (shown: Shown<KnowledgeGraphDocument>): VNode => {
  const { doc, picked, pick, named, open, locked, change } = shown;
  const [tab, show] = useState<Tab>('nodes');
  const [type, onlyType] = useState('');
  const [relation, onlyRelation] = useState('');
  const [search, find] = useState('');
  /* what was marked from elsewhere, as by the Toolbox, shows in the table it is in */
  useEffect(() => {
    if (picked.startsWith('n.')) show('nodes');
    else if (picked.startsWith('e.')) show('relations');
    else if (picked) show('types');
  }, [picked]);
  if (!doc) return <div class="tool"></div>;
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
  const has = (...texts: (GraphValue | '')[]): boolean =>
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
    onClick: () => pick(element),
  });
  return (
    <div class="tool">
      <Side>
        {tab === 'types' ? '' : <Search value={search} find={find} label="Search this knowledge graph" />}
        <span class="seg" id="kg-tabs">
          {TABS.map(([name, label]) => (
            <button key={name} class={tab === name ? 'on' : ''} data-tab={name} onClick={() => show(name)}>
              {label}
            </button>
          ))}
        </span>
      </Side>
      {tab === 'nodes' ? (
        <>
          <Kept all="All nodes" list={doc.types} to={typeOf?.name ?? ''} keep={onlyType} />
          <div class="scroll">
            <table class="grid kg-sheet" id="kg-nodes">
              <thead>
                <tr>
                  <th>Name</th>
                  {typeOf ? typeOf.properties.map(property => <th key={property}>{property}</th>) : <th>Type</th>}
                  <th>Leads to</th>
                  <th>Comes from</th>
                </tr>
              </thead>
              <tbody>
                {nodes.map(node => (
                  <tr key={node.id} {...row(`n.${node.id}`)}>
                    <td class="ttl">
                      <span class={'sq c-' + colourOf(doc.types, node.type)}></span>
                      {node.name}
                    </td>
                    {typeOf ? (
                      typeOf.properties.map(property => (
                        <td key={property} class={typeof said(node, property) === 'number' ? 'num' : ''}>
                          {String(said(node, property))}
                        </td>
                      ))
                    ) : (
                      <td>{node.type}</td>
                    )}
                    <td class="num">{doc.edges.filter(edge => edge[0] === node.id).length || ''}</td>
                    <td class="num">{doc.edges.filter(edge => edge[2] === node.id).length || ''}</td>
                  </tr>
                ))}
              </tbody>
              {locked ? (
                ''
              ) : (
                <tfoot>
                  <tr class="km-new">
                    <td colSpan={3 + (typeOf ? typeOf.properties.length : 1)}>
                      <button id="kg-node" onClick={() => add(typeOf?.name)}>
                        {ico('plus')}
                        New
                      </button>
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </>
      ) : tab === 'relations' ? (
        <>
          <Kept all="All relations" list={doc.relations} to={relation} keep={onlyRelation} />
          <div class="scroll">
            <table class="grid kg-sheet" id="kg-edges">
              <thead>
                <tr>
                  <th>From</th>
                  <th>Relation</th>
                  <th>To</th>
                </tr>
              </thead>
              <tbody>
                {edges.map(({ edge: [from, name, to], i }) => (
                  <tr key={i} {...row(`e.${i}`)}>
                    <td class="ttl">
                      <Named doc={doc} id={from} />
                    </td>
                    <td>{name}</td>
                    <td class="ttl">
                      <Named doc={doc} id={to} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div class="scroll">
          <table class="grid kg-sheet" id="kg-types">
            <thead>
              <tr>
                <th>Node type</th>
                <th>Properties</th>
                <th>Defined in</th>
                <th>Nodes</th>
              </tr>
            </thead>
            <tbody>
              {doc.types.map((one, i) => (
                <tr key={i} {...row(`t.${i}`)}>
                  <td class="ttl">
                    <span class={'sq c-' + one.colour}></span>
                    {one.name}
                  </td>
                  <td>
                    {one.properties.map(property => (
                      <span key={property} class="pill">
                        {property}
                      </span>
                    ))}
                  </td>
                  <td>
                    <Leads to={named(one.link)} open={open} />
                  </td>
                  <td class="num">{doc.nodes.filter(node => node.type === one.name).length}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <table class="grid kg-sheet" id="kg-relations">
            <thead>
              <tr>
                <th>Relation type</th>
                <th>From</th>
                <th>To</th>
                <th>Relations</th>
              </tr>
            </thead>
            <tbody>
              {doc.relations.map((one, i) => (
                <tr key={i} {...row(`r.${i}`)}>
                  <td class="ttl">{one.name}</td>
                  <td>
                    <span class={'sq c-' + colourOf(doc.types, one.from)}></span>
                    {one.from}
                  </td>
                  <td>
                    <span class={'sq c-' + colourOf(doc.types, one.to)}></span>
                    {one.to}
                  </td>
                  <td class="num">{doc.edges.filter(edge => edge[1] === one.name).length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
