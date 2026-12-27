/* What a report looks like: its pages with the data in them, or its sections, on a plane that is zoomed and moved; over
   it what the pointer works with: the frame of what is selected with its handles, what is being drawn, the lines it
   snaps to, the field a text is typed in, what a mark of a chart says, and, while the report is shared with others
   (spec 102), their pointers and what they selected. In the view Table it is the data of the report, as a grid. What
   this draws is worked out in opened.ts (useReport) and data.ts (useData). */
import { K, type ReportShown, designerWith } from './opened';
import type { VNode } from 'preact';
import { useReport } from './use-report';
import { useMemo } from 'preact/hooks';
import { MarkPicture } from './picture.tsx';
import {
  LevelHead,
  PointerMark,
  PresenceRow,
  SelectionFrame,
  Surface,
  Tab,
  TabStrip,
  keyScope,
} from '../../../../../core/client/common/tool/kit';
import { DataPage, TextField } from './data-page.tsx';
import { toolboxGroups } from './toolbox.tsx';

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
