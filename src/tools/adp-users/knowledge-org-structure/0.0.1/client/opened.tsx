/* What an organization structure looks like: an org chart, each unit a card in the colour of its sort (blue for the
   structure, green for the people, purple for the logical units, whose cards are dashed), with its icon, its name and
   who leads it or a person's role, and the units under it below it, joined at right angles. A unit whose units are
   hidden shows how many on the button under it, which hides and shows them. The lines beside the hierarchy are soft
   curves: dotted lines grey and dashed, memberships purple and working together teal, each with its label.

   A click selects a unit or a line, Shift or Ctrl adds it, a frame drawn on the empty chart selects what it touches,
   and a unit dragged onto another goes under it. With the way Relation a drag from one unit to another draws a dotted
   line. F2 or a double click renames in place, Tab adds a unit under the one selected and Enter one beside it, Space
   hides or shows what is under it, the arrows walk the chart and Ctrl with Left or Right moves a unit among those beside
   it, and Delete, the Edit menu's, takes what is selected away. A right click opens the menu of a unit, of a line, or
   of the chart. What is wrong is listed in the Problems window and marked on what it is about.

   While the chart is shared with others (spec 102), their pointers and what they marked show on it, with the row of
   who takes part at the bottom, and a click on one of them follows where that one looks. Everything this draws is
   worked out in opened.ts (useOrgChart). */
import type { VNode } from 'preact';
import type { OrgDocument } from '../document';
import {
  Arrow,
  ItemIcon,
  Leads,
  LevelHead,
  Nothing,
  PointerMark,
  PresenceRow,
  SelectionFrame,
  Surface,
  type Shown,
  keyScope,
  type Together,
} from '../../../../../core/client/portal/tool/kit';
import { ItemLabel } from '../../../../ide/ide-links/0.0.1/client/public';
import { BOX } from './layout';
import { lineColour, lookOf } from './look-of';
import { useOrgChart } from './use-org-chart';
import { viewWith } from './opened';
import { nth } from '../../../../../core/platform/present';

export const OrgChart = (props: Shown<OrgDocument> & { together?: Together }): VNode => {
  const { host, item, doc, named, open, locked, up } = props;
  const chart = useOrgChart(props);
  const { laid, selecting, findingOf, renaming, dragging, others, shared } = chart;
  if (!doc?.units.length || !laid) {
    return (
      <div
        class="org-empty"
        style="display:contents"
        onContextMenu={event => {
          event.preventDefault();
          host.shell.menu(chart.everything(), event.clientX, event.clientY);
        }}
      >
        <Nothing says="This organization structure has no units yet. The Toolbox adds one, and so does a right click here.">
          <LevelHead up={up} />
        </Nothing>
      </div>
    );
  }
  /* the field a name is typed in, in place of a unit's or over a line's middle */
  const field = (element: string, label: string): VNode => (
    <input
      class="org-edit"
      /* the name it starts with, not a value it is held to: the chart is drawn again whenever another person changes
         something, and a value would put back the name the person is typing over */
      defaultValue={label}
      aria-label="Name"
      onPointerDown={event => {
        event.stopPropagation();
      }}
      onKeyDown={event => {
        if (event.key === 'Enter') {
          event.preventDefault();
          event.stopPropagation();
          chart.typedIn(element, event.currentTarget.value);
        } else if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          chart.stopTyping();
        } else {
          event.stopPropagation();
        }
      }}
      onBlur={event => {
        if (chart.renamingNow.current === element) {
          chart.typedIn(element, event.currentTarget.value);
        }
      }}
    />
  );
  return (
    <div
      class="tool"
      ref={keyScope(chart.keys)}
      onPointerEnter={() => {
        chart.held.over(true);
      }}
      onPointerLeave={() => {
        chart.held.over(false);
      }}
    >
      <div
        class="tbody"
        role="presentation"
        onPointerDown={chart.unfollow}
        onPointerUp={chart.looked}
        onWheel={chart.looked}
        onClick={chart.looked}
      >
        <LevelHead up={up} />
        <Surface
          of={item.id}
          unpick={() => {
            props.pick('');
          }}
          band={
            locked
              ? undefined
              : (elements, adds) => {
                  selecting.band(elements, adds);
                }
          }
          menu={chart.menu}
        >
          <div
            class={'dg org-chart' + (chart.relating ? ' relating' : '') + (dragging ? ' org-moving' : '')}
            ref={chart.plane}
            style={`width:${laid.width}px;height:${laid.height}px`}
            onPointerMove={chart.pointed}
            onPointerLeave={chart.away}
            onPointerDownCapture={chart.clearRefused}
          >
            <svg>
              <Arrow />
              {laid.joints.map(joint => (
                <path key={'j' + joint.child} class="org-joint" d={joint.d} />
              ))}
              {doc.lines.map((line, i) => {
                const curve = laid.curves[i];
                if (!curve) {
                  return '';
                }
                const on = selecting.on(`l.${i}`);
                return (
                  <path
                    key={line.id || 'l' + i}
                    class={
                      'org-line org-' + line.type + (on ? ' on' : '') + (findingOf.has(`l.${i}`) ? ' org-warning' : '')
                    }
                    style={on ? undefined : `color:${lineColour(line.type)}`}
                    marker-end={line.type === 'works-with' ? undefined : on ? 'url(#ar-on)' : 'url(#ar)'}
                    d={curve.d}
                  />
                );
              })}
              {doc.lines.map((line, i) => {
                const curve = laid.curves[i];
                return curve && line.label && renaming !== `l.${i}` ? (
                  <text
                    key={'t' + (line.id || i)}
                    x={curve.middle.x.toFixed(1)}
                    y={(curve.middle.y - 6).toFixed(1)}
                    text-anchor="middle"
                  >
                    {line.label}
                  </text>
                ) : (
                  ''
                );
              })}
              {chart.band ? <path class="band" marker-end="url(#ar-on)" d={chart.band} /> : ''}
              {/* what the pointer selects a line by: a wider line along it that does not show */}
              {doc.lines.map((line, i) => {
                const curve = laid.curves[i];
                return curve ? (
                  <path
                    key={'h' + (line.id || i)}
                    class="hit"
                    data-link={`l.${i}`}
                    d={curve.d}
                    onPointerDown={selecting.press(`l.${i}`)}
                    onDblClick={() => {
                      if (!locked) {
                        chart.rename(`l.${i}`);
                      }
                    }}
                  >
                    <title>{findingOf.get(`l.${i}`)?.message ?? line.label ?? line.type}</title>
                  </path>
                ) : (
                  ''
                );
              })}
            </svg>
            {laid.boxes.map(box => {
              const i = box.at;
              const unit = nth(doc.units, i);
              const look = lookOf(unit);
              const finding = findingOf.get(`u.${i}`);
              return (
                <div
                  key={unit.id || 'u' + i}
                  class={
                    'kx org-unit org-' +
                    look.sort +
                    (finding ? ' org-warning' : '') +
                    (dragging?.at === i ? ' org-dragged' : '') +
                    (dragging?.onto === i ? ' org-onto' : '')
                  }
                  title={finding?.message ?? unit.about}
                  data-unit={i}
                  data-item={unit.id}
                  style={`left:${box.x.toFixed(1)}px;top:${box.y.toFixed(1)}px;width:${BOX.width}px;height:${BOX.height}px;color:${look.colour}`}
                  onPointerDown={chart.pressUnit(i)}
                >
                  {renaming === `u.${i}` ? (
                    field(`u.${i}`, unit.name)
                  ) : (
                    <button
                      class={'kn org-card' + (selecting.on(`u.${i}`) ? ' on' : '')}
                      data-el={`u.${i}`}
                      onDblClick={() => {
                        if (!locked) {
                          chart.rename(`u.${i}`);
                        }
                      }}
                    >
                      <ItemIcon host={host} item={look.symbol} />
                      <span class="org-words">
                        <ItemLabel host={host} item={item} linkKey={unit.id} name={unit.name || unit.id} />
                        <small class="org-sub">{look.subtitle || look.label}</small>
                      </span>
                    </button>
                  )}
                  <Leads host={host} to={named(unit.link)} open={open} short />
                  {box.kids ? (
                    <button
                      class={'org-fold' + (box.hidden ? ' folded' : '')}
                      title={box.hidden ? `Expand (${box.hidden} hidden)` : 'Collapse'}
                      aria-label={box.hidden ? 'Expand' : 'Collapse'}
                      disabled={locked}
                      onPointerDown={event => {
                        event.stopPropagation();
                      }}
                      onClick={() => {
                        chart.fold(i);
                      }}
                    >
                      {box.hidden ? String(box.hidden) : '−'}
                    </button>
                  ) : (
                    ''
                  )}
                </div>
              );
            })}
            {doc.lines.map((line, i) => {
              const curve = laid.curves[i];
              return curve && renaming === `l.${i}` ? (
                <div
                  key={'e' + (line.id || i)}
                  class="org-line-label"
                  style={`left:${(curve.middle.x - 70).toFixed(1)}px;top:${(curve.middle.y - 22).toFixed(1)}px`}
                >
                  {field(`l.${i}`, line.label ?? '')}
                </div>
              ) : (
                ''
              );
            })}
            {dragging ? (
              <div
                class="org-ghost"
                style={`left:${(dragging.point.x - BOX.width / 2).toFixed(1)}px;top:${(dragging.point.y - BOX.height / 2).toFixed(1)}px;width:${BOX.width}px;height:${BOX.height}px`}
              >
                {doc.units[dragging.at]?.name}
              </div>
            ) : (
              ''
            )}
            {chart.refused ? <div class="org-refused">{chart.refused}</div> : ''}
            {shared ? (
              <svg class="org-others" id="co-others">
                {others.map(who => {
                  const box = who.selection.map(chart.boxOf).find(found => found);
                  return box ? <SelectionFrame who={who} box={box} k={1} /> : null;
                })}
                {others.map(who => (
                  <PointerMark who={who} k={1} />
                ))}
              </svg>
            ) : null}
          </div>
        </Surface>
        {shared ? <PresenceRow presence={shared} follow={chart.follow} /> : null}
      </div>
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ OrgChart });
