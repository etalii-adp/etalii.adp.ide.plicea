/* The parts of the page of Leonida Scout beside its map: the field a question is typed in, the lists of what the map
   holds, and how high a route goes. What they work out is in use-map.ts. */
import { nth } from '../../../../../core/platform/present';
import type { VNode } from 'preact';
import { useState } from 'preact/hooks';
import { Tab, TabCount, TabStrip } from '../../../../../core/client/portal/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { regionAt } from '../model/ask';
import { heightAt } from '../model/ground';
import { kindOf, SURE } from '../model/kinds';
import { kmSaid } from '../model/shapes';
import { travelBy } from '../model/travel';
import { KIND_COLOURS, ROUTE_COLOURS } from './colours';
import { pic } from './pictures.tsx';
import { ASK_HELP as HELP, type Mapped, useHints, whereSaid } from './use-map';

export const Bar = ({ map }: { map: Mapped }): VNode => {
  const { open, setOpen, at, setAt } = useHints();
  const { answer, ask, hints, doc } = map;
  const take = (to: string): void => {
    map.setAsk(to);
    setAt(0);
  };
  const wrong = answer.faults.length > 0;
  return (
    <div class="games-leonida-bar">
      <label class={'games-leonida-ask' + (wrong ? ' wrong' : '')}>
        {ico('search')}
        <input
          class="in"
          autocomplete="off"
          spellcheck={false}
          placeholder={HELP}
          aria-label="Ask the map"
          aria-invalid={wrong}
          value={ask}
          onInput={event => {
            take(event.currentTarget.value);
            setOpen(true);
          }}
          onFocus={() => {
            setOpen(true);
          }}
          onBlur={() => {
            setOpen(false);
          }}
          onKeyDown={event => {
            const hint = hints[Math.min(at, hints.length - 1)];
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              setAt((at + (event.key === 'ArrowDown' ? 1 : hints.length - 1)) % Math.max(1, hints.length));
            } else if ((event.key === 'Tab' || event.key === 'Enter') && open && hint) {
              event.preventDefault();
              take(hint.ask);
            } else if (event.key === 'Escape') {
              setOpen(false);
            }
          }}
        />
        {ask ? (
          <button
            type="button"
            class="ib"
            title="Ask nothing"
            onMouseDown={event => {
              event.preventDefault();
              take('');
            }}
          >
            {ico('x')}
          </button>
        ) : null}
        {open && hints.length ? (
          <ul class="games-leonida-hints" role="listbox" aria-label="Clues">
            {hints.map((hint, index) => (
              <li
                key={hint.ask}
                role="option"
                aria-selected={index === Math.min(at, hints.length - 1)}
                class={index === Math.min(at, hints.length - 1) ? 'on' : ''}
                onMouseDown={event => {
                  event.preventDefault();
                  take(hint.ask);
                }}
              >
                <b>{hint.word}</b>
                <span>{hint.about}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </label>
      <span class="games-leonida-found">
        {ask.trim() && !wrong ? (
          <>
            <b>{answer.places.length}</b> of {doc.places.length} places
            {answer.where ? (
              <>
                {' '}
                and <b>{answer.land < 10 ? answer.land.toFixed(1) : Math.round(answer.land)} km²</b> of land fit
              </>
            ) : null}
          </>
        ) : (
          <>
            {doc.places.length} places, {doc.heights.length} heights, {doc.routes.length} routes
          </>
        )}
      </span>
      {ask.trim() && !wrong && !map.locked ? (
        <button type="button" class="btn" title="Keep this question on the map, to ask it again" onClick={map.keep}>
          {ico('bookmark')} Keep Question
        </button>
      ) : null}
    </div>
  );
};

const Stars = ({ count }: { count: number }): VNode | null =>
  count ? (
    <span class="games-leonida-stars" aria-label={`${count} stars`}>
      {'★'.repeat(count)}
    </span>
  ) : null;

export const Lists = ({ map }: { map: Mapped }): VNode => {
  const { doc, answer, ask, listed, picked, ground, trips } = map;
  const places = ask.trim() ? answer.places : doc.places;
  return (
    <aside class="games-leonida-side">
      <TabStrip label="What the map holds">
        <Tab
          on={listed === 'places'}
          choose={() => {
            map.list('places');
          }}
        >
          Places <TabCount count={places.length} />
        </Tab>
        <Tab
          on={listed === 'routes'}
          choose={() => {
            map.list('routes');
          }}
        >
          Routes <TabCount count={doc.routes.length} />
        </Tab>
        <Tab
          on={listed === 'questions'}
          choose={() => {
            map.list('questions');
          }}
        >
          Questions <TabCount count={doc.questions.length} />
        </Tab>
      </TabStrip>
      <div class="games-leonida-list">
        {listed === 'places'
          ? places.map(place => {
              const kind = kindOf(place.kind);
              return (
                <button
                  type="button"
                  key={place.id}
                  class={'games-leonida-row' + (picked.includes(place.id) ? ' on' : '')}
                  onClick={() => {
                    map.go(place.id);
                  }}
                >
                  <span class="games-leonida-dot" style={{ color: KIND_COLOURS[kind.colour] }}>
                    {pic(kind.icon)}
                  </span>
                  <span class="games-leonida-what">
                    <b>{place.name}</b> <Stars count={place.stars ?? 0} />
                    <small>
                      {regionAt(map.full.regions, place.at)?.name}, {Math.round(heightAt(ground, place.at))} m,{' '}
                      {SURE[place.sure].toLowerCase()}
                    </small>
                  </span>
                </button>
              );
            })
          : null}
        {listed === 'places' && ask.trim() && answer.named?.length ? (
          <>
            <p class="games-leonida-from">On the base map</p>
            {answer.named.slice(0, 14).map(one => (
              <button
                type="button"
                key={`${one.kind}:${one.name}`}
                class="games-leonida-row"
                onClick={() => {
                  map.look(one.at);
                }}
              >
                <span class="games-leonida-dot games-leonida-base">{pic(one.kind === 'street' ? 'car' : 'north')}</span>
                <span class="games-leonida-what">
                  <b>{one.name}</b>
                  <small>
                    A {one.kind}
                    {one.meters === undefined ? '' : `, ${one.meters} m`}, {whereSaid(doc, one.at)}
                  </small>
                </span>
              </button>
            ))}
          </>
        ) : null}
        {listed === 'places' && !places.length && !(ask.trim() && answer.named?.length) ? (
          <p class="games-leonida-none">
            {doc.places.length
              ? 'No place fits this question.'
              : 'No places yet. Take one from the Toolbox and click the map.'}
          </p>
        ) : null}
        {listed === 'routes'
          ? doc.routes.map(route => {
              const trip = trips.get(route.id);
              const by = travelBy(route.by);
              return (
                <button
                  type="button"
                  key={route.id}
                  class={'games-leonida-row' + (picked.includes(route.id) ? ' on' : '')}
                  onClick={() => {
                    map.go(route.id);
                  }}
                >
                  <span class="games-leonida-dot" style={{ color: ROUTE_COLOURS[route.by] }}>
                    {pic(by.icon)}
                  </span>
                  <span class="games-leonida-what">
                    <b>{route.name}</b>
                    <small>
                      {trip
                        ? `${kmSaid(trip.km)}, about ${Math.max(1, Math.round(trip.minutes))} min` +
                          (trip.over?.length ? `, over ${trip.over.slice(0, 3).join(', ')}` : `, ${trip.climbs} m up`)
                        : ''}
                    </small>
                  </span>
                </button>
              );
            })
          : null}
        {listed === 'routes' && !doc.routes.length ? (
          <p class="games-leonida-none">No routes yet. Choose Route in the Toolbox and click the places to go along.</p>
        ) : null}
        {listed === 'questions'
          ? doc.questions.map(question => (
              <button
                type="button"
                key={question.id}
                class={'games-leonida-row' + (question.ask === ask.trim() ? ' on' : '')}
                onClick={() => {
                  map.setAsk(question.ask);
                  map.go(question.id);
                }}
              >
                <span class="games-leonida-dot">{ico('search')}</span>
                <span class="games-leonida-what">
                  <b>{question.name}</b>
                  <small>{question.ask}</small>
                </span>
              </button>
            ))
          : null}
        {listed === 'questions' && !doc.questions.length ? (
          <p class="games-leonida-none">No questions are kept yet. Ask one above, then keep it.</p>
        ) : null}
      </div>
    </aside>
  );
};

const [WIDE, HIGH, EDGE] = [1000, 150, 26];
/** How high the picked route goes, along its way. */
export const Profile = ({ map }: { map: Mapped }): VNode | null => {
  const trip = map.route ? map.trips.get(map.route.id) : undefined;
  if (!map.route || !trip || trip.points.length < 2) {
    return null;
  }
  const top = Math.max(60, ...trip.high) * 1.15;
  const x = (km: number): number => EDGE + (km / Math.max(0.001, trip.km)) * (WIDE - EDGE * 2);
  const y = (meters: number): number => HIGH - 22 - (meters / top) * (HIGH - 44);
  const line = trip.far.map((km, at) => `${x(km).toFixed(1)},${y(nth(trip.high, at)).toFixed(1)}`).join(' ');
  const colour = ROUTE_COLOURS[map.route.by] ?? 'currentColor';
  const highest = trip.high.indexOf(Math.max(...trip.high));
  const move = (event: MouseEvent): void => {
    const box = (event.currentTarget as SVGElement).getBoundingClientRect();
    const km = ((((event.clientX - box.left) / box.width) * WIDE - EDGE) / (WIDE - EDGE * 2)) * trip.km;
    const at = trip.far.findIndex(far => far >= km);
    map.point(trip.points[Math.max(0, at)]);
  };
  return (
    <div class="games-leonida-profile">
      <div class="games-leonida-trip">
        <span style={{ color: colour }}>{pic(travelBy(map.route.by).icon)}</span>
        <b>{map.route.name}</b>
        <span>{kmSaid(trip.km)}</span>
        <span>about {Math.max(1, Math.round(trip.minutes))} min</span>
        {trip.over?.length ? <span>over {trip.over.slice(0, 3).join(', ')}</span> : <span>{trip.climbs} m up</span>}
        <span>highest at {Math.round(nth(trip.high, highest))} m</span>
        {trip.points.length > 1 ? (
          <button
            type="button"
            class={'btn games-leonida-fly' + (map.flying ? ' on' : '')}
            title="Fly low along this route, as somebody who goes it sees it"
            onClick={map.flyAlong}
          >
            {map.flying ? 'Stop' : 'Fly Along'}
          </button>
        ) : null}
        {trip.gap === undefined ? null : (
          <span class="games-leonida-gap">
            no way from stop {trip.gap + 1} to stop {trip.gap + 2}
          </span>
        )}
      </div>
      <svg
        viewBox={`0 0 ${WIDE} ${HIGH}`}
        preserveAspectRatio="none"
        role="img"
        aria-label="How high the route goes"
        onMouseMove={move}
        onMouseLeave={() => {
          map.point(undefined);
        }}
      >
        <polygon points={`${x(0)},${HIGH - 22} ${line} ${x(trip.km)},${HIGH - 22}`} fill={colour} fill-opacity="0.22" />
        <polyline points={line} fill="none" stroke={colour} stroke-width="2.5" vector-effect="non-scaling-stroke" />
        <line
          x1={EDGE}
          x2={WIDE - EDGE}
          y1={HIGH - 22}
          y2={HIGH - 22}
          class="games-leonida-axis"
          vector-effect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
};

/* The base map: a button that shows the base maps beside the map, to lay one under it or to take it away. */
export const Bases = ({ map }: { map: Mapped }): VNode => {
  const [open, setOpen] = useState(false);
  const { doc, found } = map;
  return (
    <div class="games-leonida-bases">
      <button
        type="button"
        class={'ib' + (doc.base ? ' on' : '')}
        aria-expanded={open}
        title="Base map"
        onClick={() => {
          if (!open) {
            map.findBases();
          }
          setOpen(!open);
        }}
      >
        {pic('layers')}
      </button>
      {open ? (
        <div class="games-leonida-lay" role="menu">
          <b>Base map</b>
          {found === undefined ? <i>Looking beside the map</i> : null}
          {found?.length === 0 ? <i>No folder with GeoJSON files beside the map</i> : null}
          {(found ?? []).map(one => (
            <button
              type="button"
              role="menuitemradio"
              aria-checked={doc.base === one.folder}
              key={one.folder}
              onClick={() => {
                map.lay(one);
                setOpen(false);
              }}
            >
              <span>{one.folder}</span>
              <small>{`${Math.round(one.wide)} km wide`}</small>
            </button>
          ))}
          <button
            type="button"
            role="menuitemradio"
            aria-checked={!doc.base}
            onClick={() => {
              map.lay(undefined);
              setOpen(false);
            }}
          >
            <span>None</span>
            <small>My own sketch</small>
          </button>
        </div>
      ) : null}
    </div>
  );
};
