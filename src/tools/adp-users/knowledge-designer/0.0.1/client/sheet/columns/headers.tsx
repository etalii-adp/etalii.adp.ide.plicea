/* The headers of the columns of a table, with their menus. */
import { type Of, dragAmong, menuUnder, signOf, typedIn, wasDragged } from '../../parts';
import { type Property, resize, useHeaders } from '../columns';
import { moveColumn } from '../../../format/operations/groups-and-columns';
import type { VNode } from 'preact';
import { ico } from '../../../../../../ide/ide-symbols/0.0.1/client/public';
import { linesOf } from './headers';
import { askProperty } from './asking';

/* The headers of the columns a view shows, which end in the button that adds a property. A press on a header opens
   the menu of its column, a header is dragged to another place among the headers, and its right border is dragged to
   make the column wider or narrower. A property is named in its header. A table that cannot be changed has the
   headers alone. */
export const Headers = (
  props: Of & {
    properties: readonly Property[];
    /* the property that is being named, if one is */
    naming: string;
    open: {
      rename: (property: string) => void;
      options: (property: string) => void;
      filter: (property: string) => void;
    };
    /* whether every row that shows is selected, and what selects them all or none; nothing in a table that cannot be
     changed */
    all?: { on: boolean; select: (on: boolean) => void } | undefined;
  },
): VNode => {
  const { picked, pick, locked, act, of, look, named, shown, view, properties, naming, open, all } = useHeaders(props);

  return (
    <tr>
      {properties.map((property, at) => {
        const { class: drawn, style } = look(property);
        /* the first header has the box that selects every row, over the boxes of the rows */
        const lead =
          all && !at ? (
            <span class="km-lead">
              <input
                type="checkbox"
                class="km-tick"
                id="km-all"
                aria-label="Select every row"
                checked={all.on}
                onClick={event => {
                  event.stopPropagation();
                }}
                onPointerDown={event => {
                  event.stopPropagation();
                }}
                onChange={event => {
                  all.select(event.currentTarget.checked);
                }}
              />
            </span>
          ) : (
            ''
          );
        const marks = {
          key: property.id,
          'data-el': `p.${property.id}`,
          'data-col': property.id,
          'data-key': property.id,
          'data-sized': drawn.includes(' sized') ? '1' : undefined,
          style,
        };
        if (naming === property.id && !locked) {
          return (
            <th {...marks} class={'on' + drawn}>
              {lead}
              {ico(signOf(property).icon)}
              <input
                class="in km-name"
                aria-label="Name of the property"
                ref={typedIn(property.name)}
                onKeyDown={event => {
                  if (event.key !== 'Enter' && event.key !== 'Escape') {
                    return;
                  }
                  event.stopPropagation();
                  named(property.id, event.currentTarget, event.key === 'Enter');
                }}
                onBlur={event => {
                  named(property.id, event.currentTarget, true);
                }}
              />
            </th>
          );
        }
        return (
          <th
            {...marks}
            class={'clk' + (picked === `p.${property.id}` ? ' on' : '') + drawn}
            title={`${property.name}: ${signOf(property).label}`}
            onPointerDown={event => {
              if (!locked) {
                dragAmong(event, event.currentTarget, true, after => {
                  act(
                    table => moveColumn(table, view.id, property.id, after),
                    () => `p.${property.id}`,
                  );
                });
              }
            }}
            onClick={event => {
              if (wasDragged()) {
                return;
              }
              const head = event.currentTarget;
              if (picked !== `p.${property.id}`) {
                pick(`p.${property.id}`);
              }
              if (!locked) {
                menuUnder(shown.host, head, linesOf(of, properties, property, open));
              }
            }}
          >
            {lead}
            {ico(signOf(property).icon)}
            {property.name}
            {locked ? (
              ''
            ) : (
              <span
                class="km-size"
                aria-hidden="true"
                title="Drag to make the column wider or narrower"
                onPointerDown={event => {
                  resize(event, of, property.id);
                }}
                onClick={event => {
                  event.stopPropagation();
                }}
              ></span>
            )}
          </th>
        );
      })}
      {locked ? (
        ''
      ) : (
        <th class="km-add">
          <button
            class="ib"
            id="km-property"
            title="Add a property"
            onClick={() => {
              askProperty(of, undefined);
            }}
          >
            {ico('plus')}
          </button>
        </th>
      )}
    </tr>
  );
};
