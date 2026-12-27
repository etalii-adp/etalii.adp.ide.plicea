/* What an image looks like: the picture on a plane that is moved and zoomed as every canvas is, with what is drawn on it,
   which a canvas of Fabric.js shows over the room (stage.ts). The row of the breadcrumbs turns and mirrors it, puts
   another picture in its place and saves a copy of it; the Toolbox crops it and draws on it. While the document is shared
   with others, what they selected and where their pointers are shows in their colours. Everything this draws is worked
   out in opened.ts. */
import type { VNode } from 'preact';
import {
  keyScope,
  LevelHead,
  PointerMark,
  PresenceRow,
  SelectionFrame,
  Side,
  ZOOM_STEP,
  ZoomBar,
} from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { useImage } from './use-image';
import { viewWith, type ImageShown } from './opened';
import type { NoPicture } from './sessions';
import { CROP, LEAST, MOST } from './stage';

export const ImageView = (props: ImageShown): VNode => {
  const { item } = props;
  const shown = useImage(props);
  const { stage, view, box, shared, no } = shown;
  const input = (
    <input
      class="im-file"
      ref={shown.file}
      type="file"
      accept=".png,.jpg,.jpeg,.bmp,.gif,image/png,image/jpeg,image/bmp,image/gif"
      aria-label="Replace picture"
      tabIndex={-1}
      onChange={shown.given}
    />
  );
  if (!shown.ready) {
    return (
      <div class="tool" onDragOver={shown.dragged} onDragLeave={shown.away} onDrop={shown.dropped}>
        <LevelHead up={shown.up} />
        {input}
        <div class="hint im-none">
          {shown.none ? NONE[shown.none.is] : 'Opening the picture'}
          <NoneDoes none={shown.none} shown={shown} />
        </div>
      </div>
    );
  }
  const does = (title: string, icon: string, run: () => void): VNode => (
    <button class="ib" title={shown.no ?? title} disabled={!!shown.no} onClick={run}>
      {ico(icon)}
    </button>
  );
  return (
    <div class="tool im" ref={keyScope(shown.keys)}>
      <Side>
        <span class="im-bar whole">
          <span class="im-says" title={`How large it is, in pixels; it is a ${shown.format} file`}>
            {shown.says}
          </span>
          {shown.cropped || shown.way === CROP ? (
            <button class="btn" disabled={!!no || !shown.cropped} onClick={shown.uncrop}>
              Remove Crop
            </button>
          ) : (
            ''
          )}
          {does('Turn left', 'turn-left', () => {
            shown.turn(false);
          })}
          {does('Turn right', 'turn-right', () => {
            shown.turn(true);
          })}
          {does('Mirror left and right', 'mirror', () => {
            shown.flip(false);
          })}
          {does('Mirror top and bottom', 'mirror-down', () => {
            shown.flip(true);
          })}
          <button
            class="btn"
            title={shown.noReplace ?? 'Put a picture from this computer in the place of this one'}
            disabled={!!shown.noReplace}
            onClick={shown.ask}
          >
            Replace Picture
          </button>
          <button
            class="btn im-save"
            title={shown.noSave ?? 'Save a copy as a new PNG, JPEG, BMP or GIF file beside this one'}
            disabled={!!shown.noSave}
            onClick={shown.saveMenu}
          >
            Save Image As
          </button>
        </span>
      </Side>
      {input}
      <div
        class={'im-room' + (shown.over ? ' over' : '')}
        ref={shown.room}
        role="application"
        aria-label={item.name}
        tabIndex={-1}
        data-zoom={view.k}
        data-ready={stage ? 'true' : undefined}
        onContextMenu={shown.menu}
        onDragOver={shown.dragged}
        onDragLeave={shown.away}
        onDrop={shown.dropped}
      >
        <div
          class="im-paper"
          style={`left:${view.x + box.x * view.k}px;top:${view.y + box.y * view.k}px;width:${box.width * view.k}px;height:${box.height * view.k}px`}
        >
          {shown.moving ? <img src={shown.moving} alt="" draggable={false} /> : ''}
        </div>
        <div class="im-canvas" ref={shown.element} />
        {shared ? (
          <svg class="im-others">
            <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
              {shared.others.map(who => (
                <g key={who.id}>
                  {who.selection.map(id => {
                    const frame = shown.frameOf(id);
                    return frame ? <SelectionFrame key={id} who={who} box={frame} k={view.k} /> : null;
                  })}
                  <PointerMark who={who} k={view.k} />
                </g>
              ))}
            </g>
          </svg>
        ) : (
          ''
        )}
        <LevelHead up={shown.up} />
        {shown.note ? <p class="im-note">{shown.note}</p> : ''}
      </div>
      <ZoomBar
        id="im-zoom"
        says={`${Math.round(view.k * 100)}%`}
        out={
          view.k > LEAST
            ? () => {
                stage?.zoomBy(1 / ZOOM_STEP);
              }
            : undefined
        }
        into={
          view.k < MOST
            ? () => {
                stage?.zoomBy(ZOOM_STEP);
              }
            : undefined
        }
        fit={() => {
          stage?.fit();
        }}
        fits="Show the whole picture"
      />
      {shared ? <PresenceRow presence={shared} follow={shown.follow} /> : ''}
    </div>
  );
};

/* what the page says of a file it cannot show as a picture */
const NONE: Readonly<Record<NoPicture['is'], string>> = {
  empty: 'This file is empty. Drop a picture here, or choose one from this computer.',
  unknown: 'This file is no PNG, JPEG, BMP or GIF picture, whatever its name says.',
  broken: 'This picture is damaged, and cannot be shown.',
  earlier:
    'This image was made with an earlier version of this tool, which kept what was drawn beside the picture. Make a picture file of it to go on working on it.',
};
/* what can be done about it */
const NoneDoes = ({
  none,
  shown,
}: {
  none: NoPicture | undefined;
  shown: ReturnType<typeof useImage>;
}): VNode | null => {
  if (none?.is === 'earlier') {
    return (
      <button
        class="btn pri"
        disabled={!!shown.noSave}
        onClick={() => {
          shown.makePicture(none.image);
        }}
      >
        Make a Picture File
      </button>
    );
  }
  return none && !shown.noReplace ? (
    <button class="btn pri" onClick={shown.ask}>
      Choose a Picture
    </button>
  ) : null;
};

/* the tool, drawn with this template */
export const view = viewWith({ ImageView });
