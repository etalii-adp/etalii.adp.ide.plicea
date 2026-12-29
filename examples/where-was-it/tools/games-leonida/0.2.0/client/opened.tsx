/* What the page of Leonida Scout looks like: the question above, the map with what stands on it, how high the picked
   route goes under it, and beside it the lists. What it works out is in opened.ts and use-map.ts. */
import type { VNode } from 'preact';
import { SELECT, type Shown } from '../../../../../core/client/portal/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import type { ToolDocument } from '../document';
import { kindOf } from '../model/kinds';
import { TRAVEL } from '../model/travel';
import { KIND_COLOURS, ROOM, ROUTE_COLOURS } from './colours';
import { viewWith } from './opened';
import { Bar, Bases, Lists, Profile } from './parts.tsx';
import { pic } from './pictures.tsx';
import { HELP, type Mapped, ROUTE_WAY, SHORE_WAY, useMap } from './use-map';

const Marks = ({ map }: { map: Mapped }): VNode => {
  const { doc, answer, ask, picked, way, through } = map;
  const asked = ask.trim() !== '' && !answer.faults.length;
  const found = new Set(answer.places.map(one => one.id));
  return (
    <div
      class={
        'games-leonida-marks' +
        (way === SELECT ? '' : ' way-' + (way === ROUTE_WAY || way === SHORE_WAY ? way : 'place'))
      }
      ref={map.marks}
    >
      {doc.regions.map(region => (
        <button
          type="button"
          key={region.id}
          class={'games-leonida-part' + (picked.includes(region.id) ? ' on' : '')}
          data-id={region.id}
          data-x={region.at[0]}
          data-y={region.at[1]}
          onPointerDown={event => {
            map.pressed(region.id, event);
          }}
        >
          {region.name}
        </button>
      ))}
      {(map.base?.named ?? []).flatMap(one =>
        one.kind === 'town' || one.kind === 'peak' || one.kind === 'street'
          ? [
              <span
                key={`${one.kind}:${one.name}`}
                class={`games-leonida-named ${one.kind}`}
                data-x={one.at[0]}
                data-y={one.at[1]}
                data-near={one.kind === 'street' ? 520 : one.kind === 'peak' ? 2600 : undefined}
              >
                {one.name}
                {one.meters === undefined ? '' : ` ${one.meters} m`}
              </span>,
            ]
          : [],
      )}
      {doc.heights.map(height => (
        <button
          type="button"
          key={height.id}
          class={`games-leonida-height ${height.sure}` + (picked.includes(height.id) ? ' on' : '')}
          data-id={height.id}
          data-x={height.at[0]}
          data-y={height.at[1]}
          title={`${height.meters} m`}
          onPointerDown={event => {
            map.pressed(height.id, event);
          }}
        >
          <i />
          <span>{height.meters}</span>
        </button>
      ))}
      {doc.places.map(place => {
        const kind = kindOf(place.kind);
        const stop = through.indexOf(place.id);
        return (
          <button
            type="button"
            key={place.id}
            class={
              `games-leonida-pin ${place.sure}` +
              (picked.includes(place.id) ? ' on' : '') +
              (asked && !found.has(place.id) ? ' out' : '') +
              (asked && found.has(place.id) ? ' hit' : '')
            }
            style={{ color: KIND_COLOURS[kind.colour] }}
            data-id={place.id}
            data-x={place.at[0]}
            data-y={place.at[1]}
            data-up={place.tall ? Math.min(40, place.tall / 4) : 0}
            onPointerDown={event => {
              map.pressed(place.id, event);
            }}
          >
            <span class="games-leonida-head">{pic(kind.icon)}</span>
            <span class="games-leonida-name">{place.name}</span>
            {stop >= 0 ? <em>{stop + 1}</em> : null}
          </button>
        );
      })}
      {way === SHORE_WAY
        ? doc.land.flatMap(land =>
            land.shore.map((point, at) => (
              <button
                type="button"
                key={`${land.id}:${at}`}
                class="games-leonida-shore"
                aria-label={`A point of the shore of ${land.name}`}
                data-x={point[0]}
                data-y={point[1]}
                onPointerDown={event => {
                  map.pressed(`shore:${land.id}:${at}`, event);
                }}
              />
            )),
          )
        : null}
      {asked && answer.heart ? (
        <span class="games-leonida-heart" data-x={answer.heart[0]} data-y={answer.heart[1]}>
          <i />
        </span>
      ) : null}
      {map.along ? (
        <span
          class="games-leonida-along"
          data-x={map.along[0]}
          data-y={map.along[1]}
          style={{ color: ROUTE_COLOURS[map.route?.by ?? ''] }}
        />
      ) : null}
    </div>
  );
};
export const View = (shown: Shown<ToolDocument>): VNode => {
  const map = useMap(shown);
  return (
    <div class="tool games-leonida">
      <div class="games-leonida-main">
        <Bar map={map} />
        <div class="games-leonida-room" ref={map.room} style={{ background: ROOM }}>
          <Marks map={map} />
          <div class="games-leonida-looks">
            <button
              type="button"
              class="games-leonida-dial"
              title="Drag to look around the map"
              onPointerDown={map.turned}
            >
              <span ref={map.compass}>{pic('north')}</span>
              <small>N</small>
            </button>
            <button
              type="button"
              class={'ib' + (map.relief ? ' on' : '')}
              aria-pressed={map.relief}
              title={map.relief ? 'Fold the map flat' : 'Unfold the map into its heights'}
              onClick={map.unfold}
            >
              {ico(map.relief ? 'fold' : 'unfold')}
            </button>
            <button type="button" class="ib" title="Look at the whole map" onClick={map.home}>
              {ico('target')}
            </button>
            <Bases map={map} />
          </div>
          {map.through.length ? (
            <div class="games-leonida-through">
              <b>{map.through.length < 2 ? 'Click the next place' : `Go along ${map.through.length} places`}</b>
              {map.through.length > 1
                ? TRAVEL.map(by => (
                    <button
                      type="button"
                      key={by.by}
                      class="btn"
                      onClick={() => {
                        map.finish(by.by);
                      }}
                    >
                      {pic(by.icon)} {by.name}
                    </button>
                  ))
                : null}
              <button type="button" class="ib" title="Draw no route" onClick={map.cancel}>
                {ico('x')}
              </button>
            </div>
          ) : null}
          {map.note ? <p class="games-leonida-note">{map.note}</p> : null}
          <p class="games-leonida-help">{HELP[map.way] ?? 'Click the map to put it there.'}</p>
          <p class="games-leonida-readout" ref={map.readout} />
          <p class="games-leonida-fan">
            {map.base
              ? `Map data ${map.base.credit || 'of a base map'}. Unofficial, not made or endorsed by the makers of the game.`
              : 'An unofficial fan sketch. Not a map of the game.'}
          </p>
        </div>
        <Profile map={map} />
      </div>
      <Lists map={map} />
    </div>
  );
};
export const view = viewWith({ View });
