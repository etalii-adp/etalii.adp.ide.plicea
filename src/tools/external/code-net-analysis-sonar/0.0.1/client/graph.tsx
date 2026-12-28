/* The graphs of the Analysis view: the heat map of blocks, the pie, the bars, and the line of a trend. Each says of the
   mark under the pointer, or with the focus, what it is and what it has; and each says in words and figures beside it,
   or in the list next to it, what it shows, so that nothing is told by a colour alone. */
import type { VNode } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { arcsOf, heatColour, lineOf, tipBeside, useBlocks, useRoom, type Part, type Said, type TipAt } from './graph';
import type { Branch, Leaf } from './layout';

const Tip = ({ tip }: { tip: TipAt | null }): VNode | null =>
  tip ? (
    <div class="sa-tip" style={{ left: tip.left, right: tip.right, top: tip.top, bottom: tip.bottom }}>
      <b>{tip.title}</b>
      {tip.rows.map(([value, label]) => (
        <span key={label}>
          <strong>{value}</strong> {label}
        </span>
      ))}
    </div>
  ) : null;

/** A heat map of blocks: each as large as what it stands for, coloured by what it has, within the frames of its folders. */
export const HeatMap = <L extends Leaf>({
  label,
  tree,
  colour,
  icon,
  name,
  said,
  pick,
  picked,
  none,
}: {
  label: string;
  tree: Branch<L>;
  colour: (of: Branch<L>) => string;
  /* the mark on a block beside its colour, where the colour says what it came to */
  icon?: (of: Branch<L>) => VNode | null;
  name: (of: Branch<L>) => string;
  said: (of: Branch<L>) => Said;
  pick: (of: Branch<L>) => void;
  picked?: string | undefined;
  none: string;
}): VNode => {
  const { at, blocks, keyed } = useBlocks(tree);
  const [tip, setTip] = useState<TipAt | null>(null);
  const drawn = useMemo(() => {
    let isFirst = true;
    return blocks.map(block => {
      const { of, x, y, width, height, kind } = block;
      const isFrame = kind === 'frame';
      const tell = (event: Event): void => {
        const mark = event.currentTarget as Element;
        if (at.current) {
          setTip(tipBeside(mark, at.current, said(of)));
        }
      };
      const one = (
        <button
          key={`${kind}:${of.path}`}
          type="button"
          class={'sa-block' + (isFrame ? ' frame' : '') + (picked === of.path ? ' on' : '')}
          style={{
            left: `${x}px`,
            top: `${y}px`,
            width: `${width}px`,
            height: `${height}px`,
            ...(isFrame ? {} : { background: colour(of) }),
          }}
          aria-label={`${name(of)}: ${said(of)
            .rows.map(([value, what]) => `${value} ${what}`)
            .join(', ')}`}
          tabIndex={isFirst ? 0 : -1}
          onPointerEnter={tell}
          onFocus={tell}
          onClick={() => {
            pick(of);
          }}
        >
          {width > 34 && height > 15 ? (
            <span>
              {icon && !isFrame ? icon(of) : null}
              {name(of)}
            </span>
          ) : null}
        </button>
      );
      isFirst = false;
      return one;
    });
  }, [blocks, colour, picked]);
  return (
    <div
      class="sa-map"
      ref={at}
      role="group"
      aria-label={label}
      onKeyDown={keyed}
      onPointerLeave={() => {
        setTip(null);
      }}
      onBlurCapture={() => {
        setTip(null);
      }}
    >
      {tree.leaves.length ? drawn : <p class="sa-none">{none}</p>}
      <Tip tip={tip} />
    </div>
  );
};

/** What the shades of a heat map stand for. */
export const HeatScale = ({ from, to }: { from: string; to: string }): VNode => (
  <span class="sa-scale">
    {from}
    <i style={{ background: `linear-gradient(90deg, ${heatColour(0.12)}, ${heatColour(1)})` }} />
    {to}
  </span>
);

/** A pie as a ring, with what it is of in its middle and its parts named and counted beside it. */
export const Pie = ({
  label,
  parts,
  middle,
  of,
  pick,
  on = [],
}: {
  label: string;
  parts: readonly Part[];
  middle: string;
  of: string;
  pick?: (key: string) => void;
  on?: readonly string[];
}): VNode => {
  const arcs = arcsOf(parts);
  const [hot, setHot] = useState('');
  const total = parts.reduce((sum, one) => sum + one.value, 0);
  /* a gap between the parts, in the background, where there is more than one */
  const gap = arcs.length > 1 ? 1.2 : 0;
  return (
    <div class="sa-pie">
      <svg
        viewBox="0 0 42 42"
        role="img"
        aria-label={`${label}: ${parts.map(one => `${one.label} ${one.value}`).join(', ')}`}
      >
        <circle cx="21" cy="21" r="15.915" fill="none" stroke="var(--line)" stroke-width="5" />
        {arcs.map(one => (
          <circle
            key={one.key}
            cx="21"
            cy="21"
            r="15.915"
            fill="none"
            stroke={one.colour}
            stroke-width={hot === one.key ? 6.5 : 5}
            stroke-dasharray={`${Math.max(0.6, one.long - gap)} ${100 - Math.max(0.6, one.long - gap)}`}
            stroke-dashoffset={25 - one.from}
            onPointerEnter={() => {
              setHot(one.key);
            }}
            onPointerLeave={() => {
              setHot('');
            }}
            onClick={() => pick?.(one.key)}
          >
            <title>{`${one.label}: ${one.value} (${Math.round(one.long)}%)`}</title>
          </circle>
        ))}
        <text x="21" y="21.5" class="sa-pie-n">
          {middle}
        </text>
        <text x="21" y="26" class="sa-pie-of">
          {of}
        </text>
      </svg>
      <div class="sa-legend">
        {parts.map(one => {
          const row = (
            <>
              {one.icon ? (
                <span style={{ color: one.colour }}>{ico(one.icon)}</span>
              ) : (
                <i style={{ background: one.colour }} />
              )}
              <span>{one.label}</span>
              <b>{one.value}</b>
              <em>{total ? `${Math.round((100 * one.value) / total)}%` : ''}</em>
            </>
          );
          const cls = 'sa-key' + (hot === one.key ? ' hot' : '');
          return pick ? (
            <button
              key={one.key}
              type="button"
              class={cls + (on.includes(one.key) ? ' on' : '')}
              disabled={!one.value}
              aria-pressed={on.includes(one.key)}
              onPointerEnter={() => {
                setHot(one.key);
              }}
              onPointerLeave={() => {
                setHot('');
              }}
              onClick={() => {
                pick(one.key);
              }}
            >
              {row}
            </button>
          ) : (
            <div key={one.key} class={cls}>
              {row}
            </div>
          );
        })}
      </div>
    </div>
  );
};

/** Values as bars that lie down, each with its name before it and its value after it. */
export const Bars = ({
  rows,
  pick,
  none = 'Nothing.',
}: {
  rows: ReadonlyArray<{
    readonly key: string;
    readonly label: string;
    readonly value: number;
    readonly said?: string;
    readonly title?: string;
    readonly lead?: VNode;
    readonly on?: boolean;
  }>;
  pick?: (key: string) => void;
  none?: string;
}): VNode => {
  const most = Math.max(1, ...rows.map(one => one.value));
  return (
    <div class="sa-bars">
      {rows.length ? null : <p class="sa-none">{none}</p>}
      {rows.map(one => {
        const row = (
          <>
            {one.lead}
            <span class="sa-bar-l">{one.label}</span>
            <span class="sa-bar">
              <i style={{ width: `${(100 * one.value) / most}%` }} />
            </span>
            <b>{one.said ?? one.value}</b>
          </>
        );
        return pick ? (
          <button
            key={one.key}
            type="button"
            class={'sa-bar-r' + (one.on ? ' on' : '')}
            title={one.title ?? one.label}
            aria-pressed={one.on}
            onClick={() => {
              pick(one.key);
            }}
          >
            {row}
          </button>
        ) : (
          <div key={one.key} class="sa-bar-r" title={one.title ?? one.label}>
            {row}
          </div>
        );
      })}
    </div>
  );
};

/** How something went over the analyses: one line on its own axis from nothing. */
export const Trend = ({
  label,
  values,
  when,
  say,
  top,
}: {
  label: string;
  values: ReadonlyArray<number | undefined>;
  when: readonly string[];
  say: (value: number) => string;
  top?: number;
}): VNode => {
  const { at, width, height } = useRoom<HTMLDivElement>();
  const [hot, setHot] = useState<number | null>(null);
  const drawn = lineOf(values, { width, height }, top);
  const last = drawn.points.at(-1);
  const shown = drawn.points.find(one => one.index === hot) ?? last;
  const value = shown ? values[shown.index] : undefined;
  return (
    <figure class="sa-trend">
      <figcaption>
        <span>{label}</span>
        <b>{value === undefined ? '' : say(value)}</b>
        <em>{shown ? when[shown.index] : ''}</em>
      </figcaption>
      <div ref={at}>
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={`${label}: ${values.map((one, index) => (one === undefined ? '' : `${when[index]} ${say(one)}`)).join(', ')}`}
          onPointerMove={event => {
            const x = event.offsetX;
            const near = [...drawn.points].sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0];
            setHot(near?.index ?? null);
          }}
          onPointerLeave={() => {
            setHot(null);
          }}
        >
          <line x1="0" x2={width} y1={height - 6} y2={height - 6} class="sa-axis" />
          {hot !== null && shown ? <line x1={shown.x} x2={shown.x} y1="0" y2={height} class="sa-axis" /> : null}
          <path d={drawn.line} />
          {shown ? <circle cx={shown.x} cy={shown.y} r="4" /> : null}
        </svg>
      </div>
    </figure>
  );
};
