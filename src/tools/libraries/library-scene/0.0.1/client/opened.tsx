/* What a scene tool looks like: the outline of what the file holds at the left, in tabs (the scene, its materials,
   animations and so on), and beside it the viewport that draws it, turned with the left button, moved with the button
   every canvas moves with and zoomed with the wheel. Under the viewport is the bar of time where anything moves. The row
   of the breadcrumbs looks at everything and through the cameras of the scene. Everything this draws is worked out in
   opened.ts. */
import type { VNode } from 'preact';
import {
  keyScope,
  PresenceRow,
  Sash,
  Side,
  StatusNote,
  Tab,
  TabCount,
  TabStrip,
} from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import type { Adapter } from './adapter';
import { useScene, viewWith, type SceneShown } from './opened';

const SceneView = <P,>(props: SceneShown & { adapter: Adapter<P> }): VNode => {
  const shown = useScene(props, props.adapter);
  if (shown.unreadable !== undefined) {
    return (
      <div class="tool">
        <div class="hint" id="unread">
          This {shown.word} cannot be shown: {shown.unreadable}. The Problems say where, and open the file as text.
        </div>
      </div>
    );
  }
  const { section, timed } = shown;
  const clip = shown.clips.find(one => one.id === timed.clip);
  return (
    <div class="tool scene" ref={keyScope(shown.keys)}>
      <Side>
        <span class="scene-bar whole">
          {shown.cameras.length ? (
            <select
              class="in"
              aria-label="Look through"
              title="What the viewport looks through"
              value={shown.through}
              onChange={event => {
                shown.lookThrough(event.currentTarget.value);
              }}
            >
              <option value="">Free view</option>
              {shown.cameras.map(camera => (
                <option key={camera.id} value={camera.id}>
                  {camera.label}
                </option>
              ))}
            </select>
          ) : (
            ''
          )}
          <button class="btn" title="Look at what is selected, or at everything (F)" onClick={shown.frame}>
            Look at It
          </button>
        </span>
      </Side>
      <div class="scene-outline" style={`width:${shown.wide}px`}>
        <TabStrip label={`Parts of the ${shown.word}`}>
          {shown.sections.map(one => (
            <Tab
              key={one.id}
              on={one.id === section?.id}
              choose={() => {
                shown.choose(one.id);
              }}
            >
              {one.label}
              {one.id !== 'scene' && one.rows.length ? <TabCount count={one.rows.length} /> : ''}
            </Tab>
          ))}
        </TabStrip>
        <div class="scene-rows" role="listbox" aria-label={section?.label} aria-multiselectable="true">
          {section?.rows.length ? (
            section.rows.map(row => (
              <button
                key={row.key}
                class={'scene-row' + (shown.ids.includes(row.key) ? ' on' : '') + (row.dim ? ' dim' : '')}
                role="option"
                aria-selected={shown.ids.includes(row.key)}
                data-key={row.key}
                style={`padding-left:${8 + row.depth * 14}px`}
                onClick={event => {
                  shown.rowPressed(row, event);
                }}
                onContextMenu={event => {
                  shown.rowMenu(row, event);
                }}
              >
                {ico(row.icon)}
                <span class="scene-name">{row.name}</span>
                {row.note ? <span class="scene-note">{row.note}</span> : ''}
                {(shown.others.get(row.key) ?? []).map(who => (
                  <span
                    key={who.name}
                    class="scene-who"
                    style={`background:${who.colour}`}
                    title={`Selected by ${who.name}`}
                  />
                ))}
              </button>
            ))
          ) : (
            <p class="hint scene-none">{section?.none}</p>
          )}
        </div>
      </div>
      <Sash id="scene-sash" grab={shown.resize} />
      <div class="scene-main">
        <div
          class="scene-room"
          ref={shown.room}
          role="application"
          aria-label={props.item.name}
          data-ready={shown.note.startsWith('Opening') ? undefined : 'true'}
        >
          {shown.note ? <p class="scene-says">{shown.note}</p> : ''}
          {shown.caption ? <p class="scene-caption">{shown.caption}</p> : ''}
        </div>
        {clip ? (
          <div class="scene-time">
            {/* Each part of the bar has a key: the parts between the first and the last come and go with what plays,
                so that a part is never matched to another by its place alone. */}
            <button key="play" class="ib" title={timed.playing ? 'Pause (Space)' : 'Play (Space)'} onClick={shown.play}>
              {ico(timed.playing ? 'pause' : 'play')}
            </button>
            {shown.clips.length > 1 ? (
              <select
                key="clips"
                class="in"
                aria-label="Animation"
                value={timed.clip}
                onChange={event => {
                  shown.clip(event.currentTarget.value);
                }}
              >
                {shown.clips.map(one => (
                  <option key={one.id} value={one.id}>
                    {one.label}
                  </option>
                ))}
              </select>
            ) : (
              <span key="clip" class="scene-clip">
                {clip.label}
              </span>
            )}
            {shown.keyed ? (
              <span key="keying" class="scene-keying">
                <button
                  class="ib"
                  title="The key before"
                  disabled={!shown.keyed.at.some(at => at < timed.seconds - 1e-4)}
                  onClick={() => {
                    shown.keyed?.go(-1);
                  }}
                >
                  {ico('left')}
                </button>
                <button
                  class={`ib scene-key${shown.keyed.here ? ' on' : ''}`}
                  title={shown.keyed.here ? 'Remove the key here (K)' : 'Set a key here (K)'}
                  aria-pressed={shown.keyed.here}
                  disabled={!shown.keyed.takes}
                  onClick={shown.keyed.toggle}
                >
                  <i class="scene-diamond" />
                </button>
                <button
                  class="ib"
                  title="The key after"
                  disabled={!shown.keyed.at.some(at => at > timed.seconds + 1e-4)}
                  onClick={() => {
                    shown.keyed?.go(1);
                  }}
                >
                  {ico('right')}
                </button>
              </span>
            ) : (
              ''
            )}
            <span key="track" class="scene-track">
              {(shown.keyed?.at ?? []).map(at => (
                <i key={at} class="scene-mark" style={`left:${clip.seconds ? (at / clip.seconds) * 100 : 0}%`} />
              ))}
              <input
                class="scene-slider"
                type="range"
                aria-label="Moment"
                min={0}
                max={clip.seconds}
                step={clip.step ?? (clip.seconds / 500 || 0.01)}
                value={timed.seconds}
                onInput={event => {
                  shown.seek(Number(event.currentTarget.value));
                }}
              />
            </span>
            <span key="moment" class="scene-moment">
              {shown.said}
            </span>
          </div>
        ) : (
          ''
        )}
      </div>
      <StatusNote>{shown.summary}</StatusNote>
      {shown.shared ? <PresenceRow presence={shown.shared} follow={shown.follow} /> : ''}
    </div>
  );
};

/* the tool of a format, drawn with this template */
export const sceneTool = viewWith({ SceneView });
