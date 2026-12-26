/* What an SVG drawing looks like: its page, with the drawing on it as a browser draws it (paper.ts), and over it what
   the pointer works with: the frame of what is selected with its handles, the points of a path, what is being drawn,
   the field a text is typed in, the group that is worked in, and, while the drawing is shared with others (spec 102),
   their pointers and what they selected. Everything this draws is worked out in opened.ts (useSvgDrawing). */
import type { VNode } from 'preact';
import {
  keyScope,
  LevelHead,
  PointerMark,
  PresenceRow,
  SelectionFrame,
  Surface,
} from '../../../../../core/client/common/tool/kit';
import { toolboxGroups } from './toolbox.tsx';
import { useSvgDrawing } from './use-svg-drawing';
import { viewWith, type SvgShown } from './opened';

const TextField = ({
  text,
  place,
  size,
  done,
  cancel,
}: {
  text: string;
  place: { x: number; y: number };
  size: number;
  done: (text: string) => void;
  cancel: () => void;
}): VNode => (
  <textarea
    class="svg-typing"
    aria-label="Text"
    ref={field => {
      if (field && !field.dataset.open) {
        field.dataset.open = 'true';
        field.focus();
        field.select();
      }
    }}
    rows={text.split('\n').length}
    style={`left:${place.x}px;top:${place.y}px;font-size:${size}px`}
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
);

export const SvgDrawing = (props: SvgShown): VNode => {
  const { item, up } = props;
  const f = useSvgDrawing(props);
  if (f.stop === 0) {
    return <div class="tool svg-tool"></div>;
  }
  if (f.stop === 1) {
    return (
      <div class="tool svg-tool">
        <div class="tbody">
          <LevelHead up={up} />
          <div class="svg-fault">
            <p>This file cannot be shown as a drawing.</p>
            <p>{f.fault}</p>
            <p>Correct it in its text, with the view Text above.</p>
          </div>
        </div>
      </div>
    );
  }
  const { page, path, corners, others, shared, turn, typing, group } = f;
  const points = corners?.map(({ x, y }) => `${x},${y}`).join(' ');
  return (
    <div
      class="tool svg-tool"
      ref={keyScope(f.keys)}
      onPointerEnter={() => {
        f.held.over(true);
      }}
      onPointerLeave={() => {
        f.held.over(false);
      }}
    >
      <div class="tbody" onPointerDown={f.unfollow} onPointerUp={f.looked} onWheel={f.looked}>
        <LevelHead up={up} />
        <Surface of={item.id} whole unpick={f.unpick} band={f.canBand ? f.band : undefined} menu={f.menu}>
          <div
            class={`dg svg-page ground-${f.ground}${f.dragging ? ' dragging' : ''}`}
            ref={f.plane}
            style={`width:${page.width}px;height:${page.height}px${f.cursor ? `;cursor:${f.cursor}` : ''}`}
            onPointerDown={f.press}
            onPointerMove={f.pointed}
            onPointerLeave={f.away}
            onDblClick={f.doubled}
          >
            <div class="svg-paper" ref={f.paper}></div>
            <svg class="svg-over">
              {f.boxes.map(({ key, box, band }) => (
                <rect
                  key={key}
                  class="svg-box"
                  data-el={key}
                  data-item={key}
                  {...(band ? {} : { 'data-unbanded': '' })}
                  x={box.x}
                  y={box.y}
                  width={box.width}
                  height={box.height}
                />
              ))}
              {group?.box ? (
                <rect
                  class="svg-group"
                  x={group.box.x - 6}
                  y={group.box.y - 6}
                  width={group.box.width + 12}
                  height={group.box.height + 12}
                />
              ) : null}
              {f.selecting.ids.length > 1
                ? f.boxes
                    .filter(({ key }) => f.selecting.on(key))
                    .map(({ key, box }) => (
                      <rect key={'s' + key} class="svg-one" x={box.x} y={box.y} width={box.width} height={box.height} />
                    ))
                : null}
              {points && !path ? <polygon class="svg-frame" points={points} /> : null}
              {turn ? (
                <>
                  <line class="svg-frame" x1={turn.from.x} y1={turn.from.y} x2={turn.at.x} y2={turn.at.y} />
                  <circle
                    class="svg-turn"
                    data-corner="turn"
                    cx={turn.at.x}
                    cy={turn.at.y}
                    r="6"
                    onPointerDown={f.pressTurn}
                  >
                    <title>Turn</title>
                  </circle>
                </>
              ) : null}
              {f.handles.map(({ handle, at }) => (
                <rect
                  key={handle}
                  class="svg-handle"
                  data-corner={handle}
                  x={at.x - 5}
                  y={at.y - 5}
                  width="10"
                  height="10"
                  onPointerDown={f.pressHandle(handle)}
                />
              ))}
              {path ? (
                <>
                  <path class="svg-outline" d={path.d} transform={path.transform} />
                  {path.points.map(({ from, place, segment, part }) =>
                    from ? (
                      <line
                        key={`l${segment}${part}`}
                        class="svg-arm"
                        x1={from.x}
                        y1={from.y}
                        x2={place.x}
                        y2={place.y}
                      />
                    ) : null,
                  )}
                  {path.points.map(one => (
                    <circle
                      key={`${one.segment}${one.part}`}
                      class={`svg-point${one.of ? ' arm' : ''}${one.marked && !one.of ? ' marked' : ''}`}
                      data-corner={one.part}
                      data-point={one.segment}
                      cx={one.place.x}
                      cy={one.place.y}
                      r={one.of ? 4 : 5.5}
                      onPointerDown={f.pressPoint(one)}
                      onDblClick={event => {
                        event.stopPropagation();
                        if (!one.of) {
                          f.takePoint(one.segment);
                        }
                      }}
                    />
                  ))}
                </>
              ) : null}
              {f.drawing ? <path class="svg-sketch" d={f.drawing.d} transform={f.drawing.transform} /> : null}
              {f.starts ? <circle class="svg-point marked" cx={f.starts.x} cy={f.starts.y} r="6" /> : null}
              {others.map(who => {
                const box = who.selection.map(f.pageBox).find(found => found);
                return box ? <SelectionFrame key={'f' + who.id} who={who} box={box} k={1} /> : null;
              })}
              {others.map(who => (
                <PointerMark key={who.id} who={who} k={1} />
              ))}
            </svg>
            {typing ? <TextField {...typing} done={f.typed} cancel={f.stopTyping} /> : null}
            {f.empty && !f.drawing && !typing ? (
              <div class="svg-hint">
                Choose a shape in the Toolbox and draw it here, or ask the agent to draw something.
              </div>
            ) : null}
          </div>
        </Surface>
        {group ? (
          <div class="svg-inside">
            <span>In {group.name}</span>
            <button type="button" onClick={f.leave}>
              Leave Group
            </button>
          </div>
        ) : null}
        {shared ? <PresenceRow presence={shared} follow={f.follow} lift={0} /> : null}
      </div>
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ SvgDrawing, toolboxGroups });
