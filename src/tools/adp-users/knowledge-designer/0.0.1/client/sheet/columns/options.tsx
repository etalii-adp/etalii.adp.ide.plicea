/* The options of a property, and editing them. */
import { COLOURS, type TableShown, menuUnder } from '../../parts';
import { type Doc, PALETTE, type Property, useOptions } from '../columns';
import type { VNode } from 'preact';
import {
  PLAIN,
  addOption,
  moveOption,
  recolourOption,
  renameOption,
  usesOf,
} from '../../../format/operations/properties';
import { deleteOption } from '../../../format/operations/property-types';
import { Handle } from '../../parts.tsx';
import { ico } from '../../../../../../ide/ide-symbols/0.0.1/client/public';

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
              onKeyDown={event => {
                if (event.key === 'Enter') {
                  event.currentTarget.blur();
                }
              }}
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
