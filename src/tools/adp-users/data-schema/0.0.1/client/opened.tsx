/* What the designer of a data schema looks like: its settings, the items that use it, and its fields; or, as text, the
   JSON Schema it stands for. */
import type { VNode } from 'preact';
import type { SchemaField, SchemaSettings } from '../document';
import {
  Dropdown,
  Add,
  Remove,
  ItemIcon,
  Required,
  type DeepReadonly,
  type Item,
  type ToolHost,
  REGION,
} from '../../../../../core/client/portal/tool/kit';
import { viewWith, type SchemaActions, chosen } from './opened';

const offered = (list: readonly string[]): VNode[] => list.map(option => <option>{option}</option>);

/* json is the JSON Schema as the lines of the highlighter, when that is what shows; formats, compatibilities and types
   are what the lists offer; used are the items that use the schema */
export const Schema = ({
  host,
  fields,
  settings,
  json,
  formats,
  compatibilities,
  types,
  used,
  locked,
  on,
}: {
  host: ToolHost;
  fields: DeepReadonly<SchemaField[]>;
  settings: DeepReadonly<SchemaSettings>;
  json: string | null;
  formats: readonly string[];
  compatibilities: readonly string[];
  types: readonly string[];
  used: readonly Item[];
  locked: boolean;
  on: SchemaActions;
}): VNode => (
  <div class="tool">
    {json !== null ? (
      <div
        key="json"
        class="code"
        role={REGION}
        aria-label="JSON"
        tabindex={0}
        dangerouslySetInnerHTML={{ __html: json }}
      />
    ) : (
      <div key="designer" class="scroll">
        <div class="form" style="padding-bottom:10px">
          <h3>Schema</h3>
          <div class="fl">
            <span>Format</span>
            <Dropdown
              id="s-format"
              data-h="format"
              value={chosen(formats, settings.format)}
              disabled={locked}
              onChange={event => {
                on.setting('format', event.currentTarget.value);
              }}
            >
              {offered(formats)}
            </Dropdown>
          </div>
          <div class="fl">
            <span>Version</span>
            <input
              class="in"
              id="s-version"
              data-h="version"
              value={settings.version}
              style="max-width:120px"
              disabled={locked}
              onChange={event => {
                on.setting('version', event.currentTarget.value);
              }}
            />
          </div>
          <div class="fl">
            <span>Compatibility</span>
            <Dropdown
              id="s-compat"
              data-h="compat"
              value={chosen(compatibilities, settings.compat)}
              disabled={locked}
              onChange={event => {
                on.setting('compat', event.currentTarget.value);
              }}
            >
              {offered(compatibilities)}
            </Dropdown>
          </div>
          <div class="fl">
            <span>Used by</span>
            <span class="chips">
              {used.length ? (
                used.map(item => (
                  <button
                    type="button"
                    class="lnk"
                    data-ent={item.id}
                    onClick={() => {
                      on.open(item);
                    }}
                  >
                    <ItemIcon host={host} item={item} />
                    {item.name}
                  </button>
                ))
              ) : (
                <span class="wait">Nothing uses this schema yet</span>
              )}
            </span>
          </div>
          <h3>Fields</h3>
        </div>
        <table class="grid">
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
          {/* with a field more or less, every row is made anew: what had the focus is gone with its row, and is not the
              same control of another field */}
          <tbody key={fields.length}>
            {fields.map((schemaField, i) => (
              <tr>
                <td>
                  <input
                    class="in mono cell"
                    data-i={i}
                    data-c="0"
                    value={schemaField[0]}
                    aria-label="Field name"
                    disabled={locked}
                    onChange={event => {
                      on.text(i, 0, event.currentTarget.value.trim());
                    }}
                  />
                </td>
                <td>
                  <Dropdown
                    class="mono cell"
                    data-i={i}
                    data-c="1"
                    aria-label="Type"
                    value={chosen(types, schemaField[1])}
                    disabled={locked}
                    onChange={event => {
                      on.text(i, 1, event.currentTarget.value.trim());
                    }}
                  >
                    {offered(types)}
                  </Dropdown>
                </td>
                <td>
                  <Required at={i} mark={{ 'data-c': '2' }} on={schemaField[2]} locked={locked} change={on.required} />
                </td>
                <td>
                  <input
                    class="in cell"
                    data-i={i}
                    data-c="3"
                    value={schemaField[3]}
                    placeholder="None"
                    aria-label="Constraint"
                    disabled={locked}
                    onChange={event => {
                      on.text(i, 3, event.currentTarget.value.trim());
                    }}
                  />
                </td>
                {/* whether the mapping is right shows on the field itself and follows what is typed, so it is marked on
                    the element each time it is drawn and not through its class here */}
                <td>
                  <input
                    class="in mono cell"
                    data-i={i}
                    data-c="4"
                    value={schemaField[4]}
                    placeholder="Not mapped"
                    aria-label="Maps to ontology"
                    disabled={locked}
                    ref={field => {
                      if (field) {
                        on.mark(field, schemaField[4]);
                      }
                    }}
                    onChange={event => {
                      const maps = event.currentTarget.value.trim();
                      on.text(i, 4, maps);
                      on.mark(event.currentTarget, maps);
                    }}
                  />
                </td>
                <td>
                  <Remove at={i} what="field" locked={locked} remove={on.remove} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div style="padding:8px 10px">{locked ? '' : <Add id="s-add" what="Field" add={on.add} />}</div>
      </div>
    )}
  </div>
);

/* the tool, drawn with this template */
export const view = viewWith({ Schema });
