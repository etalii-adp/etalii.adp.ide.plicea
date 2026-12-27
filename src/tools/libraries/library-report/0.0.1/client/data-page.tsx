/* The Table view of a report: the rows of each data set in a grid. */
import type { VNode } from 'preact';
import type { Field } from '../model/data';
import { TYPES, useData } from './data';
import type { ReportShown } from './opened';
import { readOf } from './scene';
import { useFiles } from './files';
import { LevelHead, Tab, TabStrip } from '../../../../../core/client/common/tool/kit';

export const TextField = ({
  text,
  box,
  size,
  hint,
  done,
  cancel,
}: {
  text: string;
  box: { x: number; y: number; width: number; height: number };
  size: number;
  hint: string;
  done: (text: string) => void;
  cancel: () => void;
}): VNode => (
  <div class="rp-typing" style={`left:${box.x}px;top:${box.y}px;width:${Math.max(220, box.width)}px`}>
    <textarea
      aria-label="Text"
      ref={field => {
        if (field && !field.dataset.open) {
          field.dataset.open = 'true';
          field.focus();
          field.select();
        }
      }}
      rows={Math.max(1, text.split('\n').length)}
      style={`font-size:${size}px;min-height:${Math.max(24, box.height)}px`}
      onPointerDown={event => {
        event.stopPropagation();
      }}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          cancel();
        } else if (event.key === 'Enter' && !event.shiftKey) {
          event.preventDefault();
          event.stopPropagation();
          event.currentTarget.blur();
        }
      }}
      onBlur={event => {
        done(event.currentTarget.value);
      }}
    >
      {text}
    </textarea>
    <span>
      Type words, or an expression as <code>{hint}</code>. Enter keeps it.
    </span>
  </div>
);

const FieldHead = ({ field, at, d }: { field: Field; at: number; d: ReturnType<typeof useData> }): VNode => (
  <th
    onContextMenu={event => {
      d.fieldMenu(event, at);
    }}
  >
    <input
      class="rp-field"
      aria-label={`Name of column ${at + 1}`}
      value={field.name}
      readOnly={d.fixed}
      onChange={event => {
        d.rename(field, event.currentTarget.value);
      }}
    />
    <select
      aria-label={`What ${field.name} holds`}
      disabled={d.fixed}
      value={field.type}
      onChange={event => {
        d.retype(at, event.currentTarget.value);
      }}
    >
      {TYPES.map(([type, label]) => (
        <option key={type} value={type}>
          {label}
        </option>
      ))}
    </select>
  </th>
);
/* a key that goes to the cell above or below, as in a spreadsheet */
function stepped(event: KeyboardEvent, row: number, column: number): void {
  const by = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' || event.key === 'Enter' ? 1 : 0;
  if (by) {
    event.preventDefault();
    const field = event.currentTarget as HTMLInputElement;
    field.blur();
    field
      .closest('table')
      ?.querySelector<HTMLInputElement>(`[data-cell="${row + by}.${column}"]`)
      ?.select();
  }
}
export const DataPage = (props: ReportShown): VNode => {
  const { format, doc, item, host, up } = props;
  const report = readOf(format, doc?.text ?? '');
  const files = useFiles(host, item, report.fault ? [] : format.files(report));
  const d = useData(props, format, files);
  return (
    <div class="tool rp-tool">
      <div class="tbody rp-data">
        <LevelHead up={up} />
        <div class="rp-bar">
          <TabStrip label="Data of the report" inline>
            {report.data.map(one => (
              <Tab
                key={one.name}
                on={one.name === d.data?.name}
                choose={() => {
                  d.choose(one.name);
                }}
              >
                {one.name}
              </Tab>
            ))}
          </TabStrip>
          <span class="rp-room" />
          <button type="button" class="btn" disabled={d.locked} onClick={d.addMenu}>
            Add Data
          </button>
          {d.data ? (
            <>
              <button type="button" class="btn" disabled={d.fixed} onClick={d.load}>
                Import File
              </button>
              <button type="button" class="btn" onClick={d.copy}>
                Copy as CSV
              </button>
              <button type="button" class="btn" disabled={d.locked} onClick={d.remove}>
                Remove Data
              </button>
            </>
          ) : null}
        </div>
        {report.fault ? <p class="rp-note">{report.fault.message}</p> : null}
        {!d.data && !report.fault ? (
          <p class="rp-note">
            The report has no data yet. Add some with Add Data: type it in, or read it from a CSV, JSON or XML file.
          </p>
        ) : null}
        {d.data?.kept === 'file' ? (
          <p class="rp-note">
            These rows are read from {d.data.file?.path}, beside the report. Change them in that file, and the report
            shows them.
          </p>
        ) : null}
        {d.data?.kept === 'query' ? (
          <p class="rp-note">
            {format.maker} asks a server for these rows. What stands here is a sample, which only Plicea shows.
          </p>
        ) : null}
        {d.why && d.data?.kept !== 'query' ? <p class="rp-note">{d.why}</p> : null}
        {d.data ? (
          <div class="rp-scroll">
            <table class="rp-grid">
              <thead>
                <tr>
                  <th class="rp-no" />
                  {d.sheet.fields.map((field, at) => (
                    <FieldHead key={field.name} field={field} at={at} d={d} />
                  ))}
                  {d.fixed ? null : (
                    <th class="rp-add">
                      <button type="button" class="btn" title="Add a column" onClick={d.addField}>
                        +
                      </button>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {d.rows.map((row, r) => (
                  <tr key={r}>
                    <td
                      class="rp-no"
                      onContextMenu={event => {
                        d.rowMenu(event, r);
                      }}
                    >
                      {r + 1}
                    </td>
                    {d.sheet.fields.map((field, c) => (
                      <td key={field.name} class={field.type}>
                        <input
                          aria-label={`${field.name}, row ${r + 1}`}
                          data-cell={`${r}.${c}`}
                          value={row[c] ?? ''}
                          readOnly={d.fixed}
                          onChange={event => {
                            d.set(r, c, event.currentTarget.value);
                          }}
                          onKeyDown={event => {
                            stepped(event, r, c);
                          }}
                          onPaste={event => {
                            if (d.paste(r, c, event.clipboardData?.getData('text/plain') ?? '')) {
                              event.preventDefault();
                            }
                          }}
                          onContextMenu={event => {
                            d.rowMenu(event, r);
                          }}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {d.left ? (
              <button type="button" class="btn rp-more" onClick={d.more}>
                Show more of the {d.left} rows below
              </button>
            ) : null}
            {d.fixed ? null : (
              <button type="button" class="btn rp-more" onClick={d.addRow}>
                Add Row
              </button>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
};
