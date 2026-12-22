/* What an image looks like: the picture on a plane that is moved and zoomed as every canvas is, with what is drawn on it,
   which a canvas of Fabric.js shows over the room (stage.ts). The row of the breadcrumbs turns and mirrors it and saves
   it as a file; the Toolbox crops it and draws on it. An image that shows no picture file yet asks for one: of the
   project, or from the computer. While the document is shared with others, what they selected and where their pointers
   are shows in their colours; a guest, whose page has no picture file, sees what is drawn on a white sheet. Everything
   this draws is worked out in opened.ts. */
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
  type Item,
  type Shown,
  type ToolHost,
} from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import type { ImageDocument } from '../document';
import { useChooser, useImage, viewWith, type Together } from './opened';
import { CROP, LEAST, MOST } from './stage';

export const ImageView = (props: Shown<ImageDocument> & { together?: Together }): VNode => {
  const { host, item, locked } = props;
  const shown = useImage(props);
  const { stage, view, box, shared, no } = shown;
  if (shown.choosing && !locked) {
    return (
      <div class="tool">
        <LevelHead up={shown.up} />
        <Chooser host={host} item={item} set={shown.setImage} leave={shown.leaveChoosing} />
      </div>
    );
  }
  if (!shown.ready) {
    return (
      <div class="tool">
        <LevelHead up={shown.up} />
        <div class="hint">{shown.choosing ? 'No picture file is chosen yet' : 'Opening the picture file'}</div>
      </div>
    );
  }
  const does = (title: string, icon: string, run: () => void): VNode => (
    <button class="ib" title={shown.noTurn ?? title} disabled={!!shown.noTurn} onClick={run}>
      {ico(icon)}
    </button>
  );
  return (
    <div class="tool im" ref={keyScope(shown.keys)}>
      <Side>
        <span class="im-bar whole">
          <span
            class="im-says"
            title={shown.format ? `How large it is, in pixels; the picture file is a ${shown.format} file` : undefined}
          >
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
            class="btn im-save"
            title={shown.noSave ?? 'Save the image as a new PNG, JPEG, BMP or GIF file beside this document'}
            disabled={!!shown.noSave}
            onClick={shown.saveMenu}
          >
            Save Image As
          </button>
        </span>
      </Side>
      <div
        class="im-room"
        ref={shown.room}
        role="application"
        aria-label={item.name}
        tabIndex={-1}
        data-zoom={view.k}
        data-ready={stage ? 'true' : undefined}
        onContextMenu={shown.menu}
      >
        <div
          class={'im-paper' + (shown.failed ? ' blank' : '')}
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
        {shown.failed ? <p class="im-note">The picture file is not shown here, only what is drawn on it.</p> : ''}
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

/* asks which picture file the image shows: one of the project, or one from the computer, chosen or dropped here */
const Chooser = ({
  host,
  item,
  set,
  leave,
}: {
  host: ToolHost;
  item: Item;
  set: (path: string) => void;
  leave?: () => void;
}): VNode => {
  const { files, busy, over, add, dragged, away, dropped } = useChooser(host, item, set);
  return (
    <div class={'im-choose' + (over ? ' over' : '')} onDragOver={dragged} onDragLeave={away} onDrop={dropped}>
      <div class="im-choose-in">
        <h2>Choose an image</h2>
        <p>
          Add a PNG, JPEG, BMP or GIF file from this computer, or drop it here. It is copied into the folder of this
          document, and stays as it is whatever you do to the image.
        </p>
        <label class={'btn pri im-add' + (busy ? ' busy' : '')}>
          {busy ? 'Adding the image' : 'Add From This Computer'}
          <input
            type="file"
            accept=".png,.jpg,.jpeg,.bmp,.gif,image/png,image/jpeg,image/bmp,image/gif"
            disabled={busy}
            onChange={event => void add(event.currentTarget.files?.[0])}
          />
        </label>
        {files?.length ? (
          <>
            <p>Or show one the project has already:</p>
            <ul class="im-files">
              {files.map(path => (
                <li key={path}>
                  <button
                    class="btn"
                    title={path}
                    onClick={() => {
                      set(path);
                    }}
                  >
                    {ico('image')}
                    <span>{path}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          ''
        )}
        {leave ? (
          <button class="btn" onClick={leave}>
            Cancel
          </button>
        ) : (
          ''
        )}
      </div>
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ ImageView });
