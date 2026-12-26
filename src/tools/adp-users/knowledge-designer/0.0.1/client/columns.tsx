/* The columns of a knowledge table, worked with on the table itself: the headers, where a press opens the menu of a
   column, a drag takes the column to another place and a drag of the right border makes it wider or narrower; what a
   new property is asked; and the panel of the options of a selection. Each gesture is one operation of the table, or
   a few that belong together, in one change. */
import { type Of, TYPES, type TableShown } from './parts';
import {
  EVERY_TYPE,
  type Property,
  insert,
  orAdded,
  relationIn,
  rollupIn,
  useNewProperty,
  useRelationAsked,
  useRollupAsked,
} from './columns';
import type { VNode } from 'preact';
import { HIERARCHICAL_NAME, ITSELF, PROJECT, type TablePropertyKind } from '../document';
import { rollupNames, rollupSources } from './rollup';
import { calculationName } from './calculations';
import { $ } from '../../../../../core/client/common/tool/kit';
import { setRollup } from './operations';
import { setRelationLimit, setRelationShows, setRelationTarget } from './operations/rows';

/* ---- a new property ---- */

/* What a relation is asked: what it names, the rows of this table first, then those of the other knowledge tables, the
   items of another document whose items can be linked, or the items of the project; whether a cell holds one or any
   number; and, of rows, the property they are shown and searched by. The documents are read as the dialog opens.
   Nothing is asked of the other table or document. */
const RelationAsked = (props: { shown: TableShown; of?: Property }): VNode => {
  const { target, setTarget, offered, known, named, properties, shown, of } = useRelationAsked(props);

  return (
    <>
      <label htmlFor="kp-table">Relates to</label>
      <select
        class="in"
        id="kp-table"
        onChange={event => {
          setTarget((event.currentTarget as HTMLSelectElement).value);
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
      </select>
      <label htmlFor="kp-limit">A cell holds</label>
      <select class="in" id="kp-limit">
        <option value="" selected={of?.limit !== 'one'}>
          Any number
        </option>
        <option value="one" selected={of?.limit === 'one'}>
          One
        </option>
      </select>
      <label htmlFor="kp-by">Shown by</label>
      <select class="in" id="kp-by" disabled={named.kind !== 'rows'}>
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
      </select>
    </>
  );
};

/* What a rollup is asked: what it fetches from, what it shows of each (a property of the table it fetches rows of,
   or of linked rows one by its name) and whether it shows each value or a calculation of them. */
const RollupAsked = (props: { shown: TableShown; of?: Property }): VNode => {
  const { doc, via, setVia, showing, setShowing, shows, calculations, shown, of } = useRollupAsked(props);

  return (
    <>
      <label htmlFor="kp-via">Fetches from</label>
      <select
        class="in"
        id="kp-via"
        onChange={event => {
          const chosen = (event.currentTarget as HTMLSelectElement).value;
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
      </select>
      <label htmlFor="kp-shows">Shows</label>
      {shows ? (
        <select
          class="in"
          id="kp-shows"
          onChange={event => {
            setShowing((event.currentTarget as HTMLSelectElement).value);
          }}
        >
          {shows.map(([id, name]) => (
            <option value={id} selected={showing === id}>
              {name}
            </option>
          ))}
        </select>
      ) : (
        <input
          class="in"
          id="kp-shows"
          autocomplete="off"
          placeholder="The name of a property they have"
          value={showing}
          onInput={event => {
            setShowing((event.currentTarget as HTMLInputElement).value);
          }}
        />
      )}
      {showing === HIERARCHICAL_NAME ? (
        <>
          <label htmlFor="kp-named">Named by</label>
          <select class="in" id="kp-named">
            {rollupNames(doc, { via }, shown.reach).map(([id, name]) => (
              <option value={id} selected={of?.via === via && (of.nameFrom ?? '') === id}>
                {name}
              </option>
            ))}
          </select>
        </>
      ) : (
        ''
      )}
      <label htmlFor="kp-calculate">Calculate</label>
      <select class="in" id="kp-calculate">
        <option value="" selected={!of?.calculate}>
          Show each
        </option>
        {calculations.map(one => (
          <option value={one} selected={of?.calculate === one}>
            {calculationName(one)}
          </option>
        ))}
      </select>
    </>
  );
};

/* what a new property is asked: its name, then its type, and for a relation or a rollup what it is asked */
const NewProperty = (props: { shown: TableShown }): VNode => {
  const { type, setType, shown } = useNewProperty(props);

  return (
    <>
      <label htmlFor="kp-name">Name</label>
      <input class="in" id="kp-name" autocomplete="off" />
      <label htmlFor="kp-type">Type</label>
      <select
        class="in"
        id="kp-type"
        onChange={event => {
          setType((event.currentTarget as HTMLSelectElement).value as TablePropertyKind);
        }}
      >
        {EVERY_TYPE.map(one => (
          <option value={one}>{TYPES[one].label}</option>
        ))}
      </select>
      {type === 'relation' && <RelationAsked shown={shown} />}
      {type === 'rollup' && <RollupAsked shown={shown} />}
    </>
  );
};

/* Asks the name and the type of a new property, and for a relation its table and how many rows a cell holds, and
   adds it there. Nothing is written before it is confirmed. */
export function askProperty({ shown, view }: Of, after: string | null | undefined): void {
  shown.host.shell.dialog('New Property', <NewProperty shown={shown} />, 'Add', form => {
    const name = $<HTMLInputElement>('#kp-name', form).value;
    const type = $<HTMLSelectElement>('#kp-type', form).value as TablePropertyKind;
    const relation = type === 'relation' ? relationIn(form) : undefined;
    const rollup = type === 'rollup' ? rollupIn(form) : undefined;
    shown.act(
      table => {
        const added = insert(table, view.id, name, type, after, relation, shown.item.id);
        return rollup && added.made ? orAdded(setRollup(table, added.made, rollup), added) : added;
      },
      made => `p.${made.properties.find(one => !shown.doc?.properties.some(was => was.id === one.id))?.id ?? ''}`,
    );
  });
}

/* "Edit relation": the table a relation names rows of and how many rows a cell holds, as one change once it is
   confirmed. */
export function askRelation({ shown }: Of, property: Property): void {
  shown.host.shell.dialog('Edit Relation', <RelationAsked shown={shown} of={property} />, 'Save', form => {
    const { target, limit, shows } = relationIn(form);
    shown.act(
      table => {
        const named = setRelationTarget(table, property.id, target, shown.item.id);
        const held = named.refused ? named : setRelationLimit(table, property.id, limit);
        return held.refused ? held : setRelationShows(table, property.id, shows);
      },
      () => `p.${property.id}`,
    );
  });
  $<HTMLSelectElement>('.dlg #kp-table').focus();
}

/* "Edit rollup": what a rollup fetches from, what it shows of each and the calculation, as one change once it is
   confirmed. */
export function askRollup({ shown }: Of, property: Property): void {
  shown.host.shell.dialog('Edit Rollup', <RollupAsked shown={shown} of={property} />, 'Save', form => {
    const asked = rollupIn(form);
    shown.act(
      table => setRollup(table, property.id, asked),
      () => `p.${property.id}`,
    );
  });
  $<HTMLSelectElement>('.dlg #kp-via').focus();
}
