/* The columns of a knowledge table, worked with on the table itself: the headers, where a press opens the menu of a
   column, a drag takes the column to another place and a drag of the right border makes it wider or narrower; what a
   new property is asked; and the panel of the options of a selection. Each gesture is one operation of the table, or
   a few that belong together, in one change. */
import type { VNode } from 'preact';
import { type TablePropertyKind, HIERARCHICAL_NAME, ITSELF, PROJECT } from '../document';
import {
  addCondition,
  addOption,
  addSort,
  changePropertyType,
  deleteOption,
  deleteProperty,
  duplicateProperty,
  freeze,
  groupBy,
  moveColumn,
  moveOption,
  PLAIN,
  recolourOption,
  renameOption,
  setColumn,
  setParentRelation,
  setRollup,
  setRelationLimit,
  setRelationShows,
  setRelationTarget,
  setSortDirection,
  unfreeze,
  ungroup,
  usesOf,
} from './operations';
import { Handle } from './parts.tsx';
import { COLOURS, dragAmong, menuUnder, signOf, typedIn, TYPES, wasDragged, type Of, type TableShown } from './parts';
import { comparisonsOf, groupable } from './query';
import { rollupNames, rollupSources } from './rollup';
import { calculationName } from './calculations';
import { $, type MenuEntry } from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import {
  type Doc,
  type Property,
  EVERY_TYPE,
  CHANGED_TO,
  PALETTE,
  selects,
  relationIn,
  rollupIn,
  insert,
  orAdded,
  viewIn,
  resize,
  useRelationAsked,
  useRollupAsked,
  useNewProperty,
  useHeaders,
  useOptions,
} from './columns';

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
            <option value={one.id} selected={of?.shows === one.id && (of?.target ?? '') === target}>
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
              <option value={id} selected={of?.via === via && (of?.nameFrom ?? '') === id}>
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
function askRelation({ shown }: Of, property: Property): void {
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
function askRollup({ shown }: Of, property: Property): void {
  shown.host.shell.dialog('Edit Rollup', <RollupAsked shown={shown} of={property} />, 'Save', form => {
    const asked = rollupIn(form);
    shown.act(
      table => setRollup(table, property.id, asked),
      () => `p.${property.id}`,
    );
  });
  $<HTMLSelectElement>('.dlg #kp-via').focus();
}

/* The menu of a column: what changes the property, what the view does with it, how its column shows, and what is
   beside it. An entry that does not apply to the column is not offered. */
function linesOf(
  of: Of,
  properties: readonly Property[],
  property: Property,
  open: { rename: (property: string) => void; options: (property: string) => void; filter: (property: string) => void },
): MenuEntry[] {
  const { shown, doc, view } = of;
  const { act } = shown;
  const id = property.id;
  const at = properties.indexOf(property);
  const column = view.columns?.find(one => one.property === id);
  /* the element the column is, whatever was done to it */
  const mine = (): string => `p.${id}`;
  const sort = (direction: 'ascending' | 'descending') => (): void => {
    act(table => {
      const sorts = viewIn(table, view.id)?.sorts ?? [];
      const has = sorts.findIndex(one => one.property === id);
      return has < 0 ? addSort(table, view.id, id, direction) : setSortDirection(table, view.id, has, direction);
    });
  };
  const values = doc.rows.filter(row => row.cells?.some(cell => cell.property === id)).length;
  const remove = (): void => {
    act(
      table => deleteProperty(table, id),
      () => '',
    );
  };
  return [
    {
      label: 'Rename',
      icon: 'edit',
      action: () => {
        open.rename(id);
      },
    },
    !property.title && {
      label: 'Change type',
      submenu: CHANGED_TO.map(type => ({
        label: TYPES[type].label,
        icon: TYPES[type].icon,
        checked: property.type === type,
        action: () => {
          act(table => changePropertyType(table, id, type, shown.names), mine);
        },
      })),
    },
    selects(property) && {
      label: 'Edit options',
      icon: 'list',
      action: () => {
        open.options(id);
      },
    },
    property.type === 'relation' && {
      label: 'Edit relation',
      icon: 'join',
      action: () => {
        askRelation(of, property);
      },
    },
    property.type === 'rollup' && {
      label: 'Edit rollup',
      icon: 'fetch',
      action: () => {
        askRollup(of, property);
      },
    },
    '-',
    property.type !== 'rollup' && {
      label: 'Filter',
      icon: 'filter',
      action: () => {
        act(table => addCondition(table, view.id, [], { property: id, operator: comparisonsOf(property.type)[0] }));
        open.filter(id);
      },
    },
    property.type !== 'rollup' && { label: 'Sort ascending', icon: 'up', action: sort('ascending') },
    property.type !== 'rollup' && { label: 'Sort descending', icon: 'down', action: sort('descending') },
    groupable(property) && {
      label: 'Group',
      checked: view.groupBy === id,
      action: () => {
        act(table => (view.groupBy === id ? ungroup(table, view.id) : groupBy(table, view.id, id)));
      },
    },
    /* a relation to the table itself can say which row a row is under: a view grouped by it nests the rows */
    property.type === 'relation' &&
      (!property.target || property.target === shown.item.id) && {
        label: 'Nest rows by this',
        checked: !!property.parent,
        action: () => {
          act(table => setParentRelation(table, id, shown.item.id), mine);
        },
      },
    '-',
    !property.title && {
      label: 'Hide in view',
      icon: 'eye',
      action: () => {
        act(
          table => setColumn(table, view.id, id, { visible: false }),
          () => '',
        );
      },
    },
    {
      label: 'Wrap text',
      checked: !!column?.wrap,
      action: () => {
        act(table => setColumn(table, view.id, id, { wrap: !column?.wrap }));
      },
    },
    view.freeze === id
      ? {
          label: 'Unfreeze columns',
          action: () => {
            act(table => unfreeze(table, view.id));
          },
        }
      : {
          label: 'Freeze up to column',
          action: () => {
            act(table => freeze(table, view.id, id));
          },
        },
    '-',
    {
      label: 'Move left',
      disabled: at === 0,
      action: () => {
        act(table => moveColumn(table, view.id, id, properties[at - 2]?.id), mine);
      },
    },
    {
      label: 'Move right',
      disabled: at === properties.length - 1,
      action: () => {
        act(table => moveColumn(table, view.id, id, properties[at + 1]?.id), mine);
      },
    },
    {
      label: 'Insert left',
      action: () => {
        askProperty(of, at === 0 ? null : properties[at - 1].id);
      },
    },
    {
      label: 'Insert right',
      action: () => {
        askProperty(of, id);
      },
    },
    {
      label: 'Duplicate',
      action: () => {
        act(table => {
          const copied = duplicateProperty(table, id);
          if (copied.made) {
            moveColumn(table, view.id, copied.made, id);
          }
          return copied;
        });
      },
    },
    !property.title && {
      label: 'Delete',
      action: () => {
        values
          ? shown.host.shell.dialog(
              'Delete Property',
              <p>{`Delete ${property.name} and its values in ${values} ${values === 1 ? 'row' : 'rows'}?`}</p>,
              'Delete',
              remove,
            )
          : remove();
      },
    },
  ];
}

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
    all?: { on: boolean; select: (on: boolean) => void };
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
                onClick={event => event.stopPropagation()}
                onPointerDown={event => event.stopPropagation()}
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
            onPointerDown={event =>
              locked ||
              dragAmong(event, event.currentTarget, true, after => {
                act(
                  table => moveColumn(table, view.id, property.id, after),
                  () => `p.${property.id}`,
                );
              })
            }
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
                onClick={event => event.stopPropagation()}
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

/* ---- the options of a selection ---- */

/* The panel of the options of a selection or a multiple selection: each option as its tag, which is pressed for
   another colour, with its name, which is changed in its place, how many rows have it, and what deletes it, which
   asks first where rows have it. An option is dragged to another place by its handle, or moved by its menu, and the
   last line adds one. */
export const Options = (props: { shown: TableShown; doc: Doc; property: Property }): VNode => {
  const { shown, doc, property, act, options } = useOptions(props);

  const remove = (id: string, name: string): void => {
    const uses = usesOf(doc, property.id, id);
    const gone = (): void => {
      act(table => deleteOption(table, property.id, id));
    };
    if (!uses) {
      gone();
    } else {
      shown.host.shell.dialog(
        'Delete Option',
        <p>
          {uses === 1
            ? `1 row uses ${name}. Delete it and clear that row?`
            : `${uses} rows use ${name}. Delete it and clear them?`}
        </p>,
        'Delete',
        gone,
      );
    }
  };
  return (
    <div class="km-list">
      {options.map((option, i) => {
        const colour = option.colour && COLOURS.includes(option.colour) ? option.colour : 'muted';
        const uses = usesOf(doc, property.id, option.id);
        return (
          <div key={option.id} class="fb-line km-opt" data-key={option.id} data-option={option.id}>
            <Handle
              host={shown.host}
              done={after => {
                act(table => moveOption(table, property.id, option.id, after));
              }}
              lines={() => [
                {
                  label: 'Move up',
                  disabled: i === 0,
                  action: () => {
                    act(table => moveOption(table, property.id, option.id, options[i - 2]?.id));
                  },
                },
                {
                  label: 'Move down',
                  disabled: i === options.length - 1,
                  action: () => {
                    act(table => moveOption(table, property.id, option.id, options[i + 1]?.id));
                  },
                },
                '-',
                {
                  label: 'Delete',
                  action: () => {
                    remove(option.id, option.name);
                  },
                },
              ]}
            />
            <button
              class={'pill c-' + colour}
              title="Give this option another colour"
              data-colour={option.id}
              onClick={event => {
                menuUnder(
                  shown.host,
                  event.currentTarget,
                  PALETTE.map(([to, label]) => ({
                    label,
                    checked: (option.colour ?? PLAIN) === to,
                    action: () => {
                      act(table => recolourOption(table, property.id, option.id, to));
                    },
                  })),
                );
              }}
            >
              {option.name}
            </button>
            <input
              class="in"
              aria-label="Name of the option"
              data-names={option.id}
              value={option.name}
              onKeyDown={event => event.key === 'Enter' && event.currentTarget.blur()}
              onChange={event => {
                const field = event.currentTarget;
                const name = field.value;
                /* a name that is refused leaves the option with the name it has */
                field.value = option.name;
                act(table => renameOption(table, property.id, option.id, name));
              }}
            />
            <span class="km-count">{uses === 1 ? '1 row' : `${uses} rows`}</span>
            <span class="sp"></span>
            <button
              class="ib"
              title="Delete this option"
              data-drop={option.id}
              onClick={() => {
                remove(option.id, option.name);
              }}
            >
              {ico('x')}
            </button>
          </div>
        );
      })}
      <div class="fb-line">
        {ico('plus')}
        <input
          class="in"
          id="km-option"
          placeholder="New option"
          aria-label="Name of a new option"
          onKeyDown={event => {
            if (event.key !== 'Enter') {
              return;
            }
            const field = event.currentTarget;
            const name = field.value;
            field.value = '';
            /* a new option gets a colour by turns */
            act(table => addOption(table, property.id, name, COLOURS[options.length % COLOURS.length]));
          }}
        />
      </div>
    </div>
  );
};
