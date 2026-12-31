/* The dialogs that ask for a property of a knowledge table, for its relation and for its rollup, and what each changes. */
import type { Of } from '../../parts';
import { NewProperty, RelationAsked, RollupAsked } from '../columns.tsx';
import { $ } from '../../../../../../../core/client/portal/tool/kit';
import type { TablePropertyKind } from '../../../document';
import { relationIn, rollupIn, insert, orAdded, type Property } from '../columns';
import { setRollup } from '../../../format/operations';
import { setRelationTarget, setRelationLimit, setRelationShows } from '../../../format/operations/rows';
import { h } from 'preact';

/* Asks the name and the type of a new property, and for a relation its table and how many rows a cell holds, and
   adds it there. Nothing is written before it is confirmed. */
export function askProperty({ shown, view }: Of, after: string | null | undefined): void {
  shown.host.shell.dialog('New Property', h(NewProperty, { shown }), 'Add', form => {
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

/* "Edit Relation": the table a relation names rows of and how many rows a cell holds, as one change once it is
   confirmed. */
export function askRelation({ shown }: Of, property: Property): void {
  shown.host.shell.dialog('Edit Relation', h(RelationAsked, { shown, of: property }), 'Save', form => {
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

/* "Edit Rollup": what a rollup fetches from, what it shows of each and the calculation, as one change once it is
   confirmed. */
export function askRollup({ shown }: Of, property: Property): void {
  shown.host.shell.dialog('Edit Rollup', h(RollupAsked, { shown, of: property }), 'Save', form => {
    const asked = rollupIn(form);
    shown.act(
      table => setRollup(table, property.id, asked),
      () => `p.${property.id}`,
    );
  });
  $<HTMLSelectElement>('.dlg #kp-via').focus();
}
