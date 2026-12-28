/* The columns of a knowledge table, worked with on the table itself: the headers, where a press opens the menu of a
   column, a drag takes the column to another place and a drag of the right border makes it wider or narrower; what a
   new property is asked; and the panel of the options of a selection. Each gesture is one operation of the table, or
   a few that belong together, in one change. */
import { Dropdown } from '../../../../../../core/client/portal/tool/kit';
import { TYPES, type TableShown } from '../parts';
import { EVERY_TYPE, type Property, useNewProperty, useRelationAsked, useRollupAsked } from './columns';
import type { VNode } from 'preact';
import { HIERARCHICAL_NAME, ITSELF, PROJECT, type TablePropertyKind } from '../../document';
import { rollupNames, rollupSources } from '../rollup';
import { calculationName } from '../calculations';

/* ---- a new property ---- */

/* What a relation is asked: what it names, the rows of this table first, then those of the other knowledge tables, the
   items of another document whose items can be linked, or the items of the project; whether a cell holds one or any
   number; and, of rows, the property they are shown and searched by. The documents are read as the dialog opens.
   Nothing is asked of the other table or document. */
export const RelationAsked = (props: { shown: TableShown; of?: Property }): VNode => {
  const { target, setTarget, offered, known, named, properties, shown, of } = useRelationAsked(props);

  return (
    <>
      <label htmlFor="kp-table">Relates to</label>
      <Dropdown
        id="kp-table"
        onChange={event => {
          setTarget(event.currentTarget.value);
        }}
      >
        <option value="" selected={!target}>
          Rows of this table
        </option>
        {shown.tables.map(table => (
          <option value={table.id} selected={target === table.id}>
            {`Rows of ${table.name}`}
          </option>
        ))}
        {offered.map(one => (
          <option value={one.itemId} selected={target === one.itemId}>
            {`Items of ${one.name}`}
          </option>
        ))}
        <option value={PROJECT} selected={target === PROJECT}>
          Items of the project
        </option>
        {known ? (
          ''
        ) : (
          <option value={target} selected>
            {shown.named(target)?.name ?? target}
          </option>
        )}
      </Dropdown>
      <label htmlFor="kp-limit">A cell holds</label>
      <Dropdown id="kp-limit">
        <option value="" selected={of?.limit !== 'one'}>
          Any number
        </option>
        <option value="one" selected={of?.limit === 'one'}>
          One
        </option>
      </Dropdown>
      <label htmlFor="kp-by">Shown by</label>
      <Dropdown id="kp-by" disabled={named.kind !== 'rows'}>
        <option value="" selected={!of?.shows}>
          {named.kind === 'rows' ? 'Title' : 'Name'}
        </option>
        {properties
          .filter(one => !one.title)
          .map(one => (
            <option value={one.id} selected={of?.shows === one.id && (of.target ?? '') === target}>
              {one.name}
            </option>
          ))}
      </Dropdown>
    </>
  );
};

/* What a rollup is asked: what it fetches from, what it shows of each (a property of the table it fetches rows of,
   or of linked rows one by its name) and whether it shows each value or a calculation of them. */
export const RollupAsked = (props: { shown: TableShown; of?: Property }): VNode => {
  const { doc, via, setVia, showing, setShowing, shows, calculations, shown, of } = useRollupAsked(props);

  return (
    <>
      <label htmlFor="kp-via">Fetches from</label>
      <Dropdown
        id="kp-via"
        onChange={event => {
          const chosen = event.currentTarget.value;
          setVia(chosen);
          /* of the row itself, its hierarchical name is what is most likely asked */
          setShowing(chosen === ITSELF ? HIERARCHICAL_NAME : '');
        }}
      >
        {rollupSources(doc).map(([id, name]) => (
          <option value={id} selected={via === id}>
            {name}
          </option>
        ))}
      </Dropdown>
      <label htmlFor="kp-shows">Shows</label>
      {shows ? (
        <Dropdown
          id="kp-shows"
          onChange={event => {
            setShowing(event.currentTarget.value);
          }}
        >
          {shows.map(([id, name]) => (
            <option value={id} selected={showing === id}>
              {name}
            </option>
          ))}
        </Dropdown>
      ) : (
        <input
          class="in"
          id="kp-shows"
          autocomplete="off"
          placeholder="The name of a property they have"
          value={showing}
          onInput={event => {
            setShowing(event.currentTarget.value);
          }}
        />
      )}
      {showing === HIERARCHICAL_NAME ? (
        <>
          <label htmlFor="kp-named">Named by</label>
          <Dropdown id="kp-named">
            {rollupNames(doc, { via }, shown.reach).map(([id, name]) => (
              <option value={id} selected={of?.via === via && (of.nameFrom ?? '') === id}>
                {name}
              </option>
            ))}
          </Dropdown>
        </>
      ) : (
        ''
      )}
      <label htmlFor="kp-calculate">Calculate</label>
      <Dropdown id="kp-calculate">
        <option value="" selected={!of?.calculate}>
          Show each
        </option>
        {calculations.map(one => (
          <option value={one} selected={of?.calculate === one}>
            {calculationName(one)}
          </option>
        ))}
      </Dropdown>
    </>
  );
};

/* what a new property is asked: its name, then its type, and for a relation or a rollup what it is asked */
export const NewProperty = (props: { shown: TableShown }): VNode => {
  const { type, setType, shown } = useNewProperty(props);

  return (
    <>
      <label htmlFor="kp-name">Name</label>
      <input class="in" id="kp-name" autocomplete="off" />
      <label htmlFor="kp-type">Type</label>
      <Dropdown
        id="kp-type"
        onChange={event => {
          setType(event.currentTarget.value as TablePropertyKind);
        }}
      >
        {EVERY_TYPE.map(one => (
          <option value={one}>{TYPES[one].label}</option>
        ))}
      </Dropdown>
      {type === 'relation' && <RelationAsked shown={shown} />}
      {type === 'rollup' && <RollupAsked shown={shown} />}
    </>
  );
};
