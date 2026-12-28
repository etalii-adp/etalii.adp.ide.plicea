/* What the designer of a knowledge graph looks like: its nodes, its relations and its types as tables, which of them
   shows chosen beside the breadcrumbs, and over a table what it is kept to. A row that is clicked shows in the
   Properties, which change it. */
import type { VNode } from 'preact';
import type { KnowledgeGraphDocument } from '../document';
import { Leads, Search, Side, Tab, TabStrip, type Shown } from '../../../../../core/client/portal/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { colourOf } from '../../../../libraries/library-graph-query/0.0.1/client/public';
import { viewWith, type Doc, TABS, said, useNamed, useManage } from './opened';

/* a node as a table names it: the colour of its type, and its name */
const Named = (props: { doc: Doc; id: string }): VNode => {
  const { node, doc, id } = useNamed(props);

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
  list: ReadonlyArray<{ name: string; colour?: string }>;
  to: string;
  keep: (to: string) => void;
}): VNode => (
  <div class="tb km-views kg-kinds">
    <TabStrip label={all} inline>
      {[{ name: '', colour: undefined }, ...list].map(one => (
        <Tab
          key={one.name}
          on={one.name === to}
          data-keep={one.name}
          choose={() => {
            keep(one.name);
          }}
        >
          {one.colour ? <span class={'sq c-' + one.colour}></span> : ''}
          {one.name || all}
        </Tab>
      ))}
    </TabStrip>
  </div>
);

export const Manage = (shown: Shown<KnowledgeGraphDocument>): VNode => {
  const presented = useManage(shown);
  if (presented.stop === 0) {
    return <div class="tool"></div>;
  }
  const {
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
  } = presented;

  return (
    <div class="tool">
      <Side>
        {tab === 'types' ? '' : <Search value={search} find={find} label="Search this knowledge graph" />}
        <TabStrip label="What the knowledge graph shows" id="kg-tabs" inline>
          {TABS.map(([name, label]) => (
            <Tab
              key={name}
              on={tab === name}
              data-tab={name}
              choose={() => {
                show(name);
              }}
            >
              {label}
            </Tab>
          ))}
        </TabStrip>
      </Side>
      {tab === 'nodes' ? (
        <>
          <Kept all="All nodes" list={doc.types} to={typeOf?.name ?? ''} keep={onlyType} />
          <div class="scroll">
            <table class="grid sheet-lines" id="kg-nodes">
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
                      <button
                        id="kg-node"
                        onClick={() => {
                          add(typeOf?.name);
                        }}
                      >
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
            <table class="grid sheet-lines" id="kg-edges">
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
          <table class="grid sheet-lines" id="kg-types">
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
                    <Leads host={host} to={named(one.link)} open={open} />
                  </td>
                  <td class="num">{doc.nodes.filter(node => node.type === one.name).length}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <table class="grid sheet-lines" id="kg-relations">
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

/* the tool, drawn with this template */
export const view = viewWith({ Manage });
