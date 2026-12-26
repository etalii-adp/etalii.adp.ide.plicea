/* The objects of a device: their tree at the left with a search over all of them, and at the right what the chosen one
   is and what the device answers of it, as a table where it is one. A value that can be changed is changed from here. */
import type { VNode } from 'preact';
import { InfinitySpark, Search } from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import type { MibObject } from '../document';
import { hasValue } from '../model/mib';
import { answeredOf, gridOf, useBrowse, type Node } from './browse';
import type { SnmpPage } from './page';
import { Act } from './parts.tsx';

const iconOf = (object: MibObject): string =>
  object.is === 'table' || object.is === 'row' ? 'table' : hasValue(object) ? 'tagi' : 'folder';
const TreeRow = ({ p, node, toggle }: { p: SnmpPage; node: Node; toggle: (oid: string) => void }): VNode => {
  const { object } = node;
  return (
    <button
      type="button"
      role="treeitem"
      class={'snmp-node' + (object.oid === p.object ? ' on' : '')}
      aria-selected={object.oid === p.object}
      aria-expanded={node.opens ? node.isOpen : undefined}
      aria-level={node.deep + 1}
      title={`${object.oid}${object.about ? `: ${object.about}` : ''}`}
      style={{ paddingLeft: `${6 + node.deep * 14}px` }}
      onClick={() => {
        p.pickObject(object.oid);
        if (node.opens) {
          toggle(object.oid);
        }
      }}
    >
      <span class={'snmp-chev' + (node.isOpen ? ' open' : '')}>{node.opens ? ico('chev') : null}</span>
      {ico(iconOf(object))}
      <span class="snmp-name">{object.name}</span>
    </button>
  );
};
const Values = ({ p, oid }: { p: SnmpPage; oid: string }): VNode | null => {
  const { rows, more } = answeredOf(p, oid);
  return rows.length ? (
    <>
      <table class="snmp-table snmp-values">
        <thead>
          <tr>
            <th>Object</th>
            <th>Value</th>
            <th aria-label="What can be done"></th>
          </tr>
        </thead>
        <tbody>
          {rows.map(one => (
            <tr key={one.held.oid}>
              <td title={one.held.oid}>{one.called}</td>
              <td class="snmp-value">{one.said}</td>
              <td class="snmp-does">
                {one.changes ? (
                  <Act
                    icon="edit"
                    says={`Set ${one.called}`}
                    off={p.locked}
                    act={() => {
                      p.dialogs.set(p, one.held.oid);
                    }}
                  />
                ) : null}
                <Act
                  icon="eye"
                  says={`Watch ${one.called}`}
                  off={p.locked || p.watches.some(watch => watch.oid === one.held.oid)}
                  act={() => {
                    p.watch(one.held.oid);
                  }}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {more ? <p class="snmp-none">And {more} more: choose an object further down the tree to see them.</p> : null}
    </>
  ) : null;
};
const Table = ({ p, table }: { p: SnmpPage; table: MibObject }): VNode | null => {
  const { columns, rows, more } = gridOf(p, table);
  return rows.length ? (
    <>
      <table class="snmp-table">
        <thead>
          <tr>
            <th title={table.index}>Row</th>
            {columns.map(column => (
              <th key={column.oid} title={column.about}>
                {column.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr key={row.index}>
              <th scope="row">{row.index}</th>
              {row.cells.map(cell => (
                <td key={cell.oid} title={cell.said}>
                  {cell.changes && !p.locked ? (
                    <button
                      type="button"
                      class="snmp-cell"
                      title="Set This Value"
                      onClick={() => {
                        p.dialogs.set(p, cell.oid);
                      }}
                    >
                      {cell.said || '–'}
                    </button>
                  ) : (
                    cell.said
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {more ? <p class="snmp-none">And {more} more rows.</p> : null}
    </>
  ) : null;
};
const ACCESS = { read: 'can be read', write: 'can be read and changed', none: 'is not read by itself' } as const;

export const Browse = ({ p }: { p: SnmpPage }): VNode => {
  const b = useBrowse(p);
  const object = b.object;
  const answered = b.table ? gridOf(p, b.table).rows.length : answeredOf(p, b.root).rows.length;
  return (
    <div class="snmp-browse">
      <section class="snmp-tree" aria-label="Objects">
        <div class="snmp-tools">
          <Search value={b.find} find={b.setFind} label="Search the objects by name or number" />
          <Act
            icon="file"
            says="Import MIB File"
            off={p.locked}
            act={() => {
              p.dialogs.mib(p);
            }}
          />
        </div>
        <div class="snmp-rows" role="tree" aria-label="Objects">
          {b.nodes.map(node => (
            <TreeRow key={node.object.oid} p={p} node={node} toggle={b.toggle} />
          ))}
          {b.nodes.length ? null : (
            <p class="snmp-none">
              No object has that name. Import the MIB file of the device's maker to know its objects.
            </p>
          )}
        </div>
      </section>
      <section class="snmp-object" aria-label={object?.name ?? p.object}>
        <header class="snmp-object-title">
          <h3>{object?.name ?? p.object}</h3>
          <code>{object?.oid}</code>
          <span class="sp"></span>
          <button
            type="button"
            class="btn"
            disabled={!p.live.reaches || !p.device?.host || b.isReading}
            onClick={b.read}
          >
            {b.isReading ? <InfinitySpark size={16} /> : ico('reload')} Read
          </button>
        </header>
        {object?.about ? <p class="snmp-about">{object.about}</p> : null}
        <p class="snmp-traits">
          {object?.is ? <span>{object.is}</span> : null}
          {object?.access && hasValue(object) ? <span>{ACCESS[object.access]}</span> : null}
          {object?.unit ? <span>in {object.unit}</span> : null}
          {object?.values ? <span>{object.values}</span> : null}
          {object?.module ? <span>of {object.module}</span> : null}
        </p>
        <div class="snmp-table-room">
          {b.table ? <Table p={p} table={b.table} /> : <Values p={p} oid={b.root} />}
          {answered ? null : (
            <p class="snmp-none">
              {b.isReading
                ? 'The device is being asked.'
                : p.live.reaches
                  ? 'Nothing is known here yet. Read asks the device for all there is under this object.'
                  : 'The document keeps no values here.'}
            </p>
          )}
          {b.isCut ? <p class="snmp-none">There is more on the device than was read.</p> : null}
        </div>
      </section>
    </div>
  );
};
