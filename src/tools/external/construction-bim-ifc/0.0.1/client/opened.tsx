/* What the page of a BIM model looks like: what the building is made of at the left, in tabs, and beside it the plan of
   a storey and the building in 3D, together or alone. The row of the breadcrumbs chooses the storey and the views.
   Everything this draws is worked out in opened.ts. */
import type { VNode } from 'preact';
import {
  Dropdown,
  keyScope,
  PresenceRow,
  Sash,
  Side,
  StatusNote,
  Tab,
  TabStrip,
} from '../../../../../core/client/portal/tool/kit';
import { hasDrawing } from './plan/drawings';
import { drawn } from './plan/drawings.tsx';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { bimWith, useBim, type BimShown, type Views } from './opened';
import { Plan } from './plan/plan.tsx';
import { useRoom, type RoomProps } from './room';

const Room = (props: RoomProps): VNode => {
  const { room, note, ready } = useRoom(props);
  return (
    <div
      class="bim-room"
      ref={room}
      role="application"
      aria-label={`${props.shown.item.name} in 3D`}
      data-ready={ready ? 'true' : undefined}
    >
      {note ? <p class="bim-says">{note}</p> : ''}
    </div>
  );
};
const VIEW_NAMES: ReadonlyArray<readonly [Views, string]> = [
  ['both', 'Plan and 3D'],
  ['plan', 'Plan'],
  ['room', '3D'],
];

const BimView = (props: BimShown): VNode => {
  const shown = useBim(props);
  if (shown.unreadable !== undefined) {
    return (
      <div class="tool">
        <div class="hint" id="unread">
          This BIM model cannot be shown: {shown.unreadable}. The Problems say where, and open the file as text.
        </div>
      </div>
    );
  }
  const { section, storeys, views } = shown;
  return (
    <div class="tool bim" ref={keyScope(shown.keys)}>
      <Side>
        <span class="bim-bar whole">
          {storeys.length && views !== 'room' ? (
            <Dropdown
              aria-label="Storey"
              title="The storey the plan shows, and where new elements go"
              value={shown.storey}
              onChange={event => {
                shown.goTo(event.currentTarget.value);
              }}
            >
              {[...storeys].reverse().map(one => (
                <option key={one.id} value={one.id}>
                  {one.name}
                </option>
              ))}
            </Dropdown>
          ) : (
            ''
          )}
          <Dropdown
            aria-label="Views"
            title="What shows of the building"
            value={views}
            onChange={event => {
              shown.show(event.currentTarget.value as Views);
            }}
          >
            {VIEW_NAMES.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </Dropdown>
          {views !== 'plan' && storeys.length > 1 ? (
            <label class="bim-alone" title="Show only the chosen storey in 3D">
              <input
                type="checkbox"
                checked={shown.alone}
                onChange={event => {
                  shown.setAlone(event.currentTarget.checked);
                }}
              />
              Only this storey
            </label>
          ) : (
            ''
          )}
          <button class="btn" title="Look at what is selected in 3D, or at everything (F)" onClick={shown.look}>
            Look at It
          </button>
        </span>
      </Side>
      <div class="bim-outline" style={`width:${shown.wide}px`}>
        <TabStrip label="Parts of the building">
          {shown.sections.map(one => (
            <Tab
              key={one.id}
              on={one.id === section?.id}
              choose={() => {
                shown.choose(one.id);
              }}
            >
              {one.label}
            </Tab>
          ))}
        </TabStrip>
        <div class="bim-rows" ref={shown.rows} role="listbox" aria-label={section?.label} aria-multiselectable="true">
          {section?.rows.length ? (
            section.rows.map((row, index) => (
              <button
                key={row.key || index}
                class={'bim-row' + (row.key && shown.ids.includes(row.key) ? ' on' : '') + (row.dim ? ' dim' : '')}
                role="option"
                aria-selected={!!row.key && shown.ids.includes(row.key)}
                data-key={row.key}
                style={`padding-left:${8 + row.depth * 14}px`}
                onClick={event => {
                  shown.rowPressed(row, event);
                }}
                onContextMenu={event => {
                  shown.rowMenu(row, event);
                }}
              >
                {row.colour ? (
                  <i class="bim-swatch" style={`background:${row.colour}`} />
                ) : hasDrawing(row.icon) ? (
                  drawn(row.icon)
                ) : (
                  ico(row.icon)
                )}
                <span class="bim-name">{row.name}</span>
                {row.note ? <span class="bim-note">{row.note}</span> : ''}
                {(shown.others.get(row.key) ?? []).map(who => (
                  <span
                    key={who.name}
                    class="bim-who"
                    style={`background:${who.colour}`}
                    title={`Selected by ${who.name}`}
                  />
                ))}
              </button>
            ))
          ) : (
            <p class="hint bim-none">{section?.none}</p>
          )}
        </div>
      </div>
      <Sash id="bim-sash" grab={shown.resize} />
      <div class="bim-main">
        {views === 'room' ? '' : <Plan {...shown.plan} />}
        {views === 'plan' ? '' : <Room {...shown.room} />}
      </div>
      <StatusNote>{shown.summary}</StatusNote>
      {shown.shared ? <PresenceRow presence={shown.shared} follow={shown.follow} /> : ''}
    </div>
  );
};

/** The tool of a BIM model. */
export const view = bimWith(BimView);
