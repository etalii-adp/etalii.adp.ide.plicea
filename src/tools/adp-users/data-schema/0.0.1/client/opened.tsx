/* What the designer of a data schema looks like: its settings, the items that use it, and its fields; or, as text, the
   JSON Schema it stands for. */
import type { VNode } from 'preact';
import { Add, Dropdown, ItemIcon, Remove, REGION, type Shown } from '../../../../../core/client/portal/tool/kit';
import { COMPATIBILITIES, FIELD_TYPES, FORMATS, type SchemaDocument } from '../document';
import { offered, useSchema, viewWith, type DrawnField } from './opened';

const options = (list: readonly string[], value: string): VNode[] =>
  offered(list, value).map(option => <option>{option}</option>);

const Row = ({
  field,
  at,
  locked,
  remove,
}: {
  field: DrawnField;
  at: number;
  locked: boolean;
  remove: (at: number) => void;
}): VNode => (
  <tr class={field.on ? 'on' : ''} data-el={field.element} onFocusIn={field.pick} onClick={field.pick}>
    <td>
      <input
        class="in mono cell"
        data-c="0"
        value={field.name}
        aria-label="Field name"
        disabled={locked}
        onChange={event => {
          field.set({ name: event.currentTarget.value });
          /* an empty one is not taken, and the field says what is still there */
          event.currentTarget.value = event.currentTarget.value.trim() || field.name;
        }}
      />
    </td>
    <td>
      <Dropdown
        class="mono cell"
        data-c="1"
        aria-label={`Type of ${field.name}`}
        value={field.type}
        disabled={locked}
        onChange={event => {
          field.set({ type: event.currentTarget.value });
        }}
      >
        {options(FIELD_TYPES, field.type)}
      </Dropdown>
    </td>
    <td>
      <input
        type="checkbox"
        data-c="2"
        aria-label={`Whether ${field.name} is required`}
        checked={field.required}
        disabled={locked}
        onChange={event => {
          field.set({ required: event.currentTarget.checked });
        }}
      />
    </td>
    <td>
      <input
        class="in cell"
        data-c="3"
        value={field.constraint}
        placeholder="None"
        aria-label={`Constraint of ${field.name}`}
        disabled={locked}
        onChange={event => {
          field.set({ constraint: event.currentTarget.value });
        }}
      />
    </td>
    <td>
      <input
        class={'in mono cell' + (field.lost ? ' badmap' : '')}
        data-c="4"
        list="s-mappings"
        value={field.mapsTo}
        placeholder="Not mapped"
        aria-label={`What ${field.name} maps to in the ontology`}
        title={
          field.lost
            ? `No ontology model defines ${field.mapsTo}`
            : 'Entity type and attribute, such as Meter.serialNumber'
        }
        disabled={locked}
        onChange={event => {
          field.set({ mapsTo: event.currentTarget.value });
        }}
      />
    </td>
    <td>
      <Remove at={at} what="field" locked={locked} remove={remove} />
    </td>
  </tr>
);

const Schema = (shown: Shown<SchemaDocument>): VNode => {
  const { host, locked } = shown;
  const { rows, json, fields, settings, setting, mappings, used, add, remove } = useSchema(shown);
  if (json !== null) {
    return (
      <div class="tool">
        <div
          key="json"
          class="code"
          role={REGION}
          aria-label="JSON"
          tabindex={0}
          dangerouslySetInnerHTML={{ __html: json }}
        />
      </div>
    );
  }
  return (
    <div class="tool">
      <div key="designer" class="scroll">
        <div class="form" style="padding-bottom:10px">
          <h3>Schema</h3>
          <label class="fl">
            <span>Format</span>
            <Dropdown
              id="s-format"
              value={settings.format}
              disabled={locked}
              onChange={event => {
                setting('format', event.currentTarget.value);
              }}
            >
              {options(FORMATS, settings.format)}
            </Dropdown>
          </label>
          <label class="fl">
            <span>Version</span>
            <input
              class="in"
              id="s-version"
              value={settings.version}
              style="max-width:120px"
              disabled={locked}
              onChange={event => {
                setting('version', event.currentTarget.value);
              }}
            />
          </label>
          <label class="fl">
            <span>Compatibility</span>
            <Dropdown
              id="s-compat"
              value={settings.compat}
              disabled={locked}
              onChange={event => {
                setting('compat', event.currentTarget.value);
              }}
            >
              {options(COMPATIBILITIES, settings.compat)}
            </Dropdown>
          </label>
          {used.length ? (
            <div class="fl">
              <span>Used by</span>
              <span class="chips">
                {used.map(item => (
                  <button
                    type="button"
                    class="lnk"
                    data-ent={item.id}
                    onClick={() => {
                      shown.open(item);
                    }}
                  >
                    <ItemIcon host={host} item={item} />
                    {item.name}
                  </button>
                ))}
              </span>
            </div>
          ) : null}
          <h3>Fields</h3>
        </div>
        <datalist id="s-mappings">
          {mappings.map(one => (
            <option value={one} />
          ))}
        </datalist>
        <table class="grid s-fields">
          <thead>
            <tr>
              <th>Field</th>
              <th>Type</th>
              <th>Required</th>
              <th>Constraint</th>
              <th>Maps to ontology</th>
              <th></th>
            </tr>
          </thead>
          <tbody ref={rows}>
            {fields.map((field, at) => (
              <Row field={field} at={at} locked={locked} remove={remove} />
            ))}
          </tbody>
        </table>
        <div style="padding:8px 10px">{locked ? '' : <Add id="s-add" what="Field" add={add} />}</div>
      </div>
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith(shown => <Schema {...shown} />);
