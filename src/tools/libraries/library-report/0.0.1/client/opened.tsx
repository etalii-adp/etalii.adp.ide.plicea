/* What a report looks like: its pages with the data in them, or its sections, on a plane that is zoomed and moved; over
   it what the pointer works with: the frame of what is selected with its handles, what is being drawn, the lines it
   snaps to, the field a text is typed in, what a mark of a chart says, and, while the report is shared with others
   (spec 102), their pointers and what they selected. In the view Table it is the data of the report, as a grid. What
   this draws is worked out in opened.ts (useReport) and data.ts (useData). */
import type { VNode } from 'preact';
import { useMemo } from 'preact/hooks';
import {
  keyScope,
  LevelHead,
  PointerMark,
  PresenceRow,
  SelectionFrame,
  Surface,
  Tab,
  TabStrip,
} from '../../../../../core/client/common/tool/kit';
import type { Field } from '../model/data';
import { TYPES, useData } from './data';
import { useFiles } from './files';
import { designerWith, K, useReport, type ReportShown } from './opened';
import { MarkPicture } from './picture.tsx';
import { readOf } from './scene';
import { toolboxGroups } from './toolbox.tsx';

const TextField = ({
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
const DataPage = (props: ReportShown): VNode => {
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

const DesignPage = (props: ReportShown): VNode => {
  const { item, up, format } = props;
  const f = useReport(props);
  const full = f.stop === 2 ? f : undefined;
  /* what does not change from one drag or hover to the next is not drawn again */
  const pictures = useMemo(
    () =>
      full?.marks.map((mark, i) => {
        const address = full.pictureFor(mark.source);
        return <MarkPicture key={i} mark={mark} {...(address === undefined ? {} : { address })} />;
      }),
    [full?.marks, full?.marks.map(mark => full.pictureFor(mark.source) ?? '').join('').length],
  );
  if (!full) {
    return f.stop === 1 ? (
      <div class="tool rp-tool">
        <div class="tbody">
          <LevelHead up={up} />
          <div class="rp-fault">
            <p>This file cannot be shown as a report.</p>
            <p>{f.fault}</p>
            <p>Correct it in its text, with the view Text above.</p>
          </div>
        </div>
      </div>
    ) : (
      <div class="tool rp-tool" />
    );
  }
  const { scene, shift, typing, box, tip } = full;
  /* how much higher a section is while its lower edge is dragged */
  const growth = (section: string | undefined): number =>
    full.edge !== undefined && full.edge.key === section ? full.edge.by : 0;
  return (
    <div
      class="tool rp-tool"
      ref={keyScope(full.keys)}
      onPointerEnter={() => {
        full.held.over(true);
      }}
      onPointerLeave={() => {
        full.held.over(false);
      }}
    >
      <div class="tbody" onPointerDown={full.unfollow} onPointerUp={full.looked} onWheel={full.looked}>
        <LevelHead up={up} />
        <div class="rp-bar rp-ways">
          <TabStrip label="How the report shows" inline>
            <Tab
              on={full.mode === 'preview'}
              choose={() => {
                full.looks('preview');
              }}
            >
              Preview
            </Tab>
            <Tab
              on={full.mode === 'design'}
              choose={() => {
                full.looks('design');
              }}
            >
              Design
            </Tab>
          </TabStrip>
          <button type="button" class="btn" onClick={full.pageSetup}>
            Page Setup
          </button>
        </div>
        <Surface of={item.id} whole unpick={full.unpick} band={full.canBand ? full.band : undefined} menu={full.menu}>
          <div
            class={`dg rp-plane ${full.mode}${full.dragging ? ' dragging' : ''}`}
            ref={full.plane}
            style={`width:${full.width}px;height:${full.height}px${full.cursor ? `;cursor:${full.cursor}` : ''}`}
            onPointerDown={full.press}
            onPointerMove={full.pointed}
            onPointerLeave={full.away}
            onDblClick={full.doubled}
          >
            {scene.sheets.map(sheet => (
              <div
                key={`${sheet.section ?? ''}${sheet.box.y}`}
                class={`rp-sheet${sheet.offered ? ' offered' : ''}`}
                style={`left:${sheet.box.x * K}px;top:${sheet.box.y * K}px;width:${sheet.box.width * K}px;height:${(sheet.box.height + growth(sheet.section)) * K}px`}
              />
            ))}
            <svg
              class="rp-paper"
              viewBox={`0 0 ${scene.width} ${scene.height}`}
              width={full.width}
              height={full.height}
            >
              {full.mode === 'design'
                ? scene.spots.map(({ key, box: own }) => (
                    <rect key={key} class="rp-outline" x={own.x} y={own.y} width={own.width} height={own.height} />
                  ))
                : null}
              {shift
                ? full.marks.map((mark, i) => (
                    <g
                      key={i}
                      {...(full.isMoving(mark.key)
                        ? { transform: `translate(${shift.x / K} ${shift.y / K})`, opacity: 0.75 }
                        : {})}
                    >
                      {pictures?.[i]}
                    </g>
                  ))
                : pictures}
            </svg>
            {scene.sheets.map(sheet =>
              sheet.section === undefined ? null : (
                <button
                  key={sheet.section}
                  type="button"
                  class={`rp-section${full.pickedSection === sheet.section ? ' on' : ''}`}
                  style={`top:${sheet.box.y * K}px`}
                  title={sheet.offered ? 'Put something on it to add this section' : 'Select the section'}
                  onPointerDown={event => {
                    event.stopPropagation();
                  }}
                  onClick={() => {
                    full.pickSection(sheet.section ?? '');
                  }}
                >
                  {sheet.label}
                </button>
              ),
            )}
            <svg class="rp-over" width={full.width} height={full.height}>
              {full.boxes.map(({ id, key, box: own }) => (
                <rect
                  key={id}
                  class="rp-box"
                  data-el={key}
                  data-item={key}
                  x={own.x}
                  y={own.y}
                  width={own.width}
                  height={own.height}
                />
              ))}
              {full.mode === 'design'
                ? scene.sheets.map(sheet =>
                    sheet.offered ? null : (
                      <line
                        key={`e${sheet.section}`}
                        class="rp-edge"
                        x1={0}
                        x2={sheet.box.width * K}
                        y1={(sheet.box.y + sheet.box.height + growth(sheet.section)) * K}
                        y2={(sheet.box.y + sheet.box.height + growth(sheet.section)) * K}
                        onPointerDown={full.pressEdge(sheet)}
                      >
                        <title>Drag to make the section higher or lower</title>
                      </line>
                    ),
                  )
                : null}
              {full.frames.map((own, i) => (
                <rect key={`f${i}`} class="rp-one" x={own.x} y={own.y} width={own.width} height={own.height} />
              ))}
              {box && full.handles.length ? (
                <rect class="rp-frame" x={box.x} y={box.y} width={box.width} height={box.height} />
              ) : null}
              {full.guides.map((guide, i) =>
                guide.x === undefined ? (
                  <line key={`g${i}`} class="rp-guide" x1={0} x2={full.width} y1={guide.y} y2={guide.y} />
                ) : (
                  <line key={`g${i}`} class="rp-guide" x1={guide.x} x2={guide.x} y1={0} y2={full.height} />
                ),
              )}
              {full.handles.map(({ handle, x, y }) => (
                <rect
                  key={handle}
                  class="rp-handle"
                  data-corner={handle}
                  x={x - 4.5}
                  y={y - 4.5}
                  width="9"
                  height="9"
                  onPointerDown={full.pressHandle(handle)}
                />
              ))}
              {full.drawing ? <rect class="rp-sketch" {...full.drawing} /> : null}
              {full.others.map(who => {
                const own = who.selection.map(full.boxFor).find(found => found);
                return own ? <SelectionFrame key={'f' + who.id} who={who} box={own} k={1} /> : null;
              })}
              {full.others.map(who => (
                <PointerMark key={who.id} who={who} k={1} />
              ))}
            </svg>
            {typing ? (
              <TextField {...typing} hint={format.expressions.hint} done={full.typed} cancel={full.stopTyping} />
            ) : null}
            {tip ? (
              <div class="rp-tip" style={`left:${tip.x + 14}px;top:${tip.y + 14}px`}>
                {tip.text}
              </div>
            ) : null}
            {full.empty && !full.drawing ? (
              <div class="rp-hint">
                Choose a chart, a table or a text in the Toolbox and put it here, or ask the agent to make the report.
              </div>
            ) : null}
            {scene.more ? <div class="rp-below">{scene.more}</div> : null}
          </div>
        </Surface>
        {full.shared ? <PresenceRow presence={full.shared} follow={full.follow} lift={0} /> : null}
      </div>
    </div>
  );
};
/* the designer and the data are two pages, as each has hooks of its own */
const ReportPage = (props: ReportShown): VNode =>
  props.shows === 'table' ? <DataPage {...props} /> : <DesignPage {...props} />;

/** The tool of a format, drawn with this template. */
export const reportDesigner = designerWith({ ReportPage, toolboxGroups });
