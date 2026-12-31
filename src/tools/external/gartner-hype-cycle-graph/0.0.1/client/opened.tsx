/* What the diagram of a Gartner hype cycle graph looks like: each trend as a banner over time, in a segment for each
   phase it goes through, with its name before it; a trigger as a dot at its moment; a bent arrow from what influences
   a trend to the peak of that trend; and the years on a ruler that stays at the bottom. */
import type { VNode } from 'preact';
import type { HypeGraphDocument } from '../document';
import {
  Arrow,
  DiagramRoom,
  Leads,
  LevelHead,
  NameField,
  Notes,
  Nothing,
  Side,
  type Shown,
  type Together,
} from '../../../../../core/client/portal/tool/kit';
import { ItemLabel } from '../../../../ide/ide-links/0.0.1/client/public';
import { FIFTHS, monthName, monthOf } from '../format/months';
import { Ruler } from './ruler.tsx';
import { viewWith, GRID } from './view-with';
import { PHASES, phasesOf } from './influences';
import { bent, useHypeGraph } from './opened';
import { nth, present } from '../../../../../core/platform/present';

export const HypeGraph = (props: Shown<HypeGraphDocument> & { together?: Together }): VNode => {
  const { host, item, named, open, up } = props;
  const { diagram, controls, boxOf, laid, tags, picks, choose, all, setAll, shows } = useHypeGraph(props);
  const { doc, selecting, renaming } = diagram;
  const counted = { origin: { x: laid.x(0), y: laid.y(0) }, wide: laid.wide / FIFTHS };
  if (!doc || !(doc.trends.length + doc.triggers.length + (doc.notes?.length ?? 0))) {
    return (
      <Nothing says="This hype cycle graph has no trends yet. The Toolbox adds one.">
        <LevelHead up={up} />
        <Notes {...counted} />
      </Nothing>
    );
  }
  const { first, count, wide, x, y, width, height, phases } = laid;
  /* the field a name is typed in, in its place */
  const field = (element: string, name: string): VNode => (
    <NameField naming={diagram} element={element} name={name} typed={controls.typed} look="kn km-edit" />
  );

  return (
    <DiagramRoom
      shown={props}
      diagram={diagram}
      controls={controls}
      boxOf={boxOf}
      counted={counted}
      look="km-graph"
      style={`width:${width}px;min-height:${height}px`}
      ruled
      under={<Ruler first={first} count={count} at={x} width={width} />}
      above={
        <>
          <Side>
            <span class="km-legend hide-s">
              {PHASES.map(([name, colour]) => (
                <span>
                  <i class={'sq c-' + colour}></i>
                  {name}
                </span>
              ))}
            </span>
          </Side>
          {tags.length ? (
            <div class="tb km-tags">
              <span>Filter by tags</span>
              <span class="seg">
                <button
                  class={all ? '' : 'on'}
                  data-tags="any"
                  onClick={() => {
                    setAll(false);
                  }}
                >
                  Any
                </button>
                <button
                  class={all ? 'on' : ''}
                  data-tags="all"
                  onClick={() => {
                    setAll(true);
                  }}
                >
                  All
                </button>
              </span>
              {tags.map(tag => (
                <button
                  key={tag}
                  class={'pill' + (picks.includes(tag) ? ' on' : '')}
                  data-tag={tag}
                  aria-pressed={picks.includes(tag)}
                  onClick={() => {
                    choose(picks.includes(tag) ? picks.filter(other => other !== tag) : [...picks, tag]);
                  }}
                >
                  {tag}
                </button>
              ))}
            </div>
          ) : (
            ''
          )}
        </>
      }
    >
      <svg>
        <Arrow />
        {doc.influences.map((influence, i) => {
          const to = doc.trends[influence.to];
          const from = influence.trend === undefined ? undefined : doc.trends[influence.trend];
          const trigger = influence.trigger === undefined ? undefined : doc.triggers[influence.trigger];
          if (!to || !shows(to) || !(from ? shows(from) : trigger)) {
            return '';
          }
          /* it leaves the last phase of a trend, or the dot of a trigger, and arrives at the peak */
          const last = from ? present(phasesOf(from).at(-1), 'phasesOf(from).at(-1)') : undefined;
          const row = from ? from.row : present(trigger, 'trigger').row;
          const down = to.row >= row;
          const peak = present(nth(phases, influence.to)[0], 'phases[influence.to][0]');
          return (
            <path
              key={i}
              marker-end="url(#ar)"
              d={bent(
                last ? x((last.from + last.to) / 2) : x(monthOf(present(trigger, 'trigger').at)),
                last ? y(row) + (down ? GRID.banner + 1 : -1) : y(row) + GRID.banner / 2 + (down ? 8 : -8),
                x((peak.from + peak.to) / 2),
                y(to.row) + (down ? -4 : GRID.banner + 4),
              )}
            />
          );
        })}
      </svg>
      {doc.trends.map((trend, i) =>
        shows(trend) ? (
          <div
            key={'t' + i}
            class="kx km-trendbar"
            style={`left:${x(monthOf(trend.start))}px;top:${y(trend.row)}px;height:${GRID.banner}px`}
            data-move={`t.${i}`}
            data-item={trend.id}
            onPointerDown={selecting.press(`t.${i}`)}
          >
            <span class="km-before">
              {renaming === `t.${i}` ? (
                field(`t.${i}`, trend.name)
              ) : (
                <ItemLabel host={host} item={item} linkKey={trend.id} name={trend.name} />
              )}
            </span>
            <button
              class={'km-banner' + (selecting.on(`t.${i}`) ? ' on' : '')}
              data-el={`t.${i}`}
              title={`${trend.name}: ${monthName(trend.start)} to ${monthName(trend.stop)}${trend.description ? `\n${trend.description}` : ''}`}
              aria-label={trend.name}
              onDblClick={() => {
                controls.renames(`t.${i}`);
              }}
            >
              {nth(phases, i).map(phase => (
                <i
                  class={'c-' + phase.colour}
                  data-phase={phase.name}
                  style={`width:${((phase.to - phase.from) * wide).toFixed(1)}px`}
                ></i>
              ))}
            </button>
            <Leads host={host} to={named(trend.link)} open={open} short />
          </div>
        ) : (
          ''
        ),
      )}
      {doc.triggers.map((trigger, i) => (
        <div
          key={'g' + i}
          class="kx km-trigger"
          style={`left:${x(monthOf(trigger.at))}px;top:${y(trigger.row)}px;height:${GRID.banner}px`}
          data-move={`g.${i}`}
          data-item={trigger.id}
          onPointerDown={selecting.press(`g.${i}`)}
        >
          {renaming === `g.${i}` ? (
            field(`g.${i}`, trigger.name)
          ) : (
            <button
              class={'kn' + (selecting.on(`g.${i}`) ? ' on' : '')}
              data-el={`g.${i}`}
              onDblClick={() => {
                controls.renames(`g.${i}`);
              }}
            >
              <ItemLabel
                host={host}
                item={item}
                linkKey={trigger.id}
                name={`${trigger.name} · ${monthName(trigger.at)}`}
              />
            </button>
          )}
          <i class="km-dot c-purple"></i>
          <Leads host={host} to={named(trigger.link)} open={open} short />
        </div>
      ))}
    </DiagramRoom>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ HypeGraph });
