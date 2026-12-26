/* What the diagram of the dependencies looks like: beside the breadcrumbs the options the program chooses
   between, its levels and Refresh, on the canvas the cards of the classes with what each takes, in frames where one or all of
   several answer, and the legend as a layer over the canvas, closed to an icon until it is asked for. Everything this
   draws is worked out in opened.ts (useDependencies). */
import type { ComponentChildren, VNode } from 'preact';
import { useState } from 'preact/hooks';
import {
  InfinitySpark,
  keyScope,
  Side,
  StatusNote,
  Surface,
  type Item,
  type Tool,
  type ToolHost,
} from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { LIVES } from '../analysis';
import { rowOf, type Cap } from '../composition';
import type { Level } from '../kept';
import type { DependenciesLanguage } from '../language';
import { shown, SIZES, type Frame, type PlacedCard } from '../layout';
import { isUsed, lineLook, toolWith, withChoice } from './opened';
import { levelsOf, type DependenciesView } from './program-sheet';
import { useDependencies } from './use-dependencies';

/* the pictures of the levels: a socket, a socket on a box, and a box */
const PICTURES: Readonly<Record<Level, string>> = {
  interfaces: 'M8 2.500a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5M8 7.500v6M5 13.500h6',
  both: 'M8 1.500a2 2 0 1 1 0 4 2 2 0 0 1 0-4M8 5.500V8M2.500 8h11v5.500h-11zM2.500 10.500h11',
  classes: 'M2.500 3h11v10h-11zM2.500 6h11M5 8.500h6M5 10.500h4',
};
const Picture = ({ level }: { level: Level }): VNode => (
  <svg class="dp-picture" viewBox="0 0 16 16" aria-hidden="true">
    <path d={PICTURES[level]} />
  </svg>
);

const Levels = ({ of }: { of: DependenciesView }): VNode => (
  <Side>
    <div class="dp-side">
      {of.optional ? (
        <button
          type="button"
          class="tbtn dp-choice"
          id="dp-options"
          aria-haspopup="dialog"
          data-chosen={of.chosen !== ''}
          title="What the program chooses, and which choice to look at"
          onClick={event => {
            of.raise(event.currentTarget, now => <Options of={now} />);
          }}
        >
          {ico('filter')}
          <span>{of.chosen || 'Options'}</span>
          {ico('chev')}
        </button>
      ) : null}
      <div class="seg" role="group" aria-label="Level">
        {levelsOf(of.language).map(([level, label]) => (
          <button
            key={level}
            type="button"
            class={of.level === level ? 'on' : ''}
            aria-pressed={of.level === level}
            data-level={level}
            onClick={() => {
              of.look({ level });
            }}
          >
            <Picture level={level} />
            {label}
          </button>
        ))}
      </div>
      <button
        type="button"
        class="ib"
        id="dp-refresh"
        aria-label="Refresh"
        title={`Read the ${of.language.name} source again`}
        disabled={of.reading}
        onClick={of.refresh}
      >
        {of.reading ? <InfinitySpark size={18} /> : ico('reload')}
      </button>
    </div>
  </Side>
);

/* The options of the program in the popup of their button: each switch with its values and Either, and whether what is
   not used shows. It stays open while a person tries one choice after another beside the diagram, so it holds what was
   chosen itself, and hands it on. */
const Options = ({ of }: { of: () => DependenciesView }): VNode => {
  const [pick, setPick] = useState(of().pick);
  const [idle, setIdle] = useState(of().idle);
  const choose = (id: string, value: string | undefined): void => {
    const now = withChoice(pick, id, value);
    setPick(now);
    of().look({ pick: now });
  };
  return (
    <div class="menu dp-options" role="dialog" aria-label="Options of the program">
      {(of().analysis?.switches ?? []).map(one => (
        <div class="dp-option" key={one.id} role="group" aria-label={one.label} data-switch={one.label}>
          <span title={one.code}>{one.label}</span>
          <div class="seg">
            {[...one.values, { id: undefined, label: 'Either' }].map(value => (
              <button
                key={value.label}
                type="button"
                class={pick[one.id] === value.id ? 'on' : ''}
                aria-pressed={pick[one.id] === value.id}
                onClick={() => {
                  choose(one.id, value.id);
                }}
              >
                {value.label}
              </button>
            ))}
          </div>
        </div>
      ))}
      <label class="dp-idle">
        <input
          type="checkbox"
          checked={idle}
          onChange={event => {
            const shows = event.currentTarget.checked;
            setIdle(shows);
            of().look({ idle: shows });
          }}
        />
        Show what is not used
      </label>
    </div>
  );
};

const CapRow = ({ cap, letter, children }: { cap: Cap; letter: string; children?: ComponentChildren }): VNode => (
  <span class="dp-cap" title={cap.service}>
    <b aria-hidden="true">{cap.form === 'abstract' ? 'A' : letter}</b>
    <span class="dp-name">{cap.label}</span>
    {cap.key === undefined ? children : <i>key "{cap.key}"</i>}
  </span>
);

const CardOf = ({ of, one, inFrame }: { of: DependenciesView; one: PlacedCard; inFrame?: Frame }): VNode | null => {
  const { showing, language } = of;
  if (!showing) {
    return null;
  }
  const { card } = one;
  const used = isUsed(one, showing);
  if (!used && !of.idle) {
    return null;
  }
  const wrong = showing.wrong.get(card.id);
  const life = card.life ?? 'made';
  const [x, y] = inFrame ? [one.x - inFrame.x - 1, one.y - inFrame.y - 1] : [one.x, one.y];
  return (
    <div
      class={`dp-card life-${life}${used ? '' : ' off'}${of.selected === card.id ? ' on' : ''}${wrong ? ' wrong' : ''}`}
      style={`left:${x}px;top:${y}px;width:${one.width}px;height:${one.height}px`}
      data-card={card.id}
      data-item={card.id}
      role="button"
      tabIndex={0}
      aria-pressed={of.selected === card.id}
      aria-label={card.label}
      title={wrong?.map(each => each.message).join('\n')}
      onPointerDown={inFrame ? undefined : of.startOn(card.id)}
      onClick={() => {
        of.select(card.id);
      }}
      onDblClick={() => {
        of.open(card.id);
      }}
      onKeyDown={event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          of.select(card.id);
        }
      }}
    >
      {one.caps.map(cap => (
        <CapRow key={cap.service + (cap.key ?? '')} cap={cap} letter={language.service.letter}>
          {one.stands.length > 1 ? <i>{one.stands.length} answer</i> : ''}
        </CapRow>
      ))}
      {one.body ? (
        <span class="dp-head">
          <span class="dp-name">{card.label}</span>
          <span class="dp-life">
            {card.life ? language.lives[card.life] : ''}
            {card.root ? <i>{card.root}</i> : ''}
          </span>
        </span>
      ) : (
        ''
      )}
      {one.rows ? (
        <span class="dp-rows">
          {card.takes.map((take, row) => {
            const state = showing.rows.get(rowOf(card.id, row));
            const bad = showing.wrong.has(rowOf(card.id, row));
            return (
              <span key={row} class={`dp-row is-${state ?? 'unread'}${bad ? ' wrong' : ''}`} title={take.type}>
                <b class={`dp-by by-${take.by ?? 'constructor'}`} aria-hidden="true" />
                <span>{take.name}</span>
                <code>{shown(take.type, take.many)}</code>
              </span>
            );
          })}
        </span>
      ) : (
        ''
      )}
    </div>
  );
};

const FrameOf = ({ of, frame }: { of: DependenciesView; frame: Frame }): VNode | null => {
  const { laid, showing } = of;
  if (!laid || !showing) {
    return null;
  }
  const cards = frame.cards.flatMap(id => laid.cards.get(id) ?? []);
  const used = cards.some(one => isUsed(one, showing));
  if (!used && !of.idle) {
    return null;
  }
  return (
    <div
      class={`dp-frame${used ? '' : ' off'}`}
      style={`left:${frame.x}px;top:${frame.y}px;width:${frame.width}px;height:${frame.height}px`}
      data-frame={frame.id}
      onPointerDown={of.startOn(frame.id)}
    >
      {frame.caps.map((cap, at) => (
        <CapRow key={cap.service + (cap.key ?? '')} cap={cap} letter={of.language.service.letter}>
          {at ? '' : <i>{frame.all ? `all of ${cards.length}` : 'one of'}</i>}
        </CapRow>
      ))}
      {cards.slice(1).map(one => (
        <span class="dp-or" key={one.card.id} style={`top:${one.y - frame.y - SIZES.or - 1}px`}>
          {frame.all ? 'and' : 'or'}
        </span>
      ))}
      {cards.map(one => (
        <CardOf key={one.card.id} of={of} one={one} inFrame={frame} />
      ))}
    </div>
  );
};

const Legend = ({ of }: { of: DependenciesView }): VNode => {
  const { language } = of;
  if (!of.legend) {
    return (
      <button
        type="button"
        class="dp-legend-open"
        aria-label="Show the legend"
        aria-expanded={false}
        title="Legend"
        onClick={() => {
          of.setLegend(true);
        }}
      >
        <svg class="dp-picture" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M2.500 3h3v3h-3zM2.500 10h3v3h-3zM8.500 4.500h5M8.500 11.500h5" />
        </svg>
      </button>
    );
  }
  return (
    <section class="dp-legend" aria-label="Legend">
      <header>
        <b>Legend</b>
        <button
          type="button"
          class="ib"
          aria-label="Close the legend"
          title="Close the legend"
          onClick={() => {
            of.setLegend(false);
          }}
        >
          {ico('x')}
        </button>
      </header>
      <h4>How long it lives</h4>
      {LIVES.map(life => (
        <p key={life}>
          <i class={`dp-swatch life-${life}`} />
          <b>{language.lives[life]}</b> {language.means[life]}
        </p>
      ))}
      <h4>How it gets in</h4>
      {(['constructor', 'property', 'field'] as const).map(way => (
        <p key={way}>
          <b class={`dp-by by-${way}`} aria-hidden="true" />
          <svg class="dp-sample" viewBox="0 0 30 8" aria-hidden="true">
            <path class={`dp-line by-${way}`} d="M1 4h28" />
          </svg>
          {language.ways[way]}
        </p>
      ))}
      <h4>What answers</h4>
      <p>
        <span class="dp-cap">
          <b aria-hidden="true">{language.service.letter}</b>
        </span>
        {`The ${language.service.one.toLowerCase()} it is asked for by`}
      </p>
      <p>
        <i class="dp-swatch framed" />
        One of these, by what the program chooses, or all of them where a list is taken
      </p>
      <p>
        <i class="dp-swatch off" />
        Not used in what you look at
      </p>
      <p>
        <i class="dp-swatch wrong" />
        Something is wrong: the Problems say what
      </p>
    </section>
  );
};

export const Dependencies = (props: { item: Item; host: ToolHost; language: DependenciesLanguage }): VNode => {
  const of = useDependencies(props);
  const { laid, showing } = of;
  const lines = laid?.lines.filter(line => of.idle || showing?.active.has(line.id)) ?? [];
  return (
    <div class="tool dp" ref={keyScope(of.keys)} data-reading={of.reading}>
      <Levels of={of} />
      {of.note ? <StatusNote>{of.note}</StatusNote> : ''}
      <div class="tbody dp-body">
        {of.says === undefined && laid && showing ? (
          <>
            <Surface
              of={`dependencies:${of.item.id}`}
              whole
              unpick={() => {
                of.select(undefined);
              }}
              menu={of.menu}
            >
              <div class="dg dp-plane" ref={of.plane} style={`width:${laid.width}px;height:${laid.height}px`}>
                <svg class="dp-lines" width={laid.width} height={laid.height} aria-hidden="true">
                  {lines.map(line => (
                    <g key={line.id} class={lineLook(line, of)}>
                      <path d={line.d} />
                      <path class="dp-tip" d={`M${line.end.x} ${line.end.y}l-8 -4v8z`} />
                    </g>
                  ))}
                </svg>
                {laid.frames.map(frame => (
                  <FrameOf key={frame.id} of={of} frame={frame} />
                ))}
                {[...laid.cards.values()].map(one =>
                  one.frame === undefined ? <CardOf key={one.card.id} of={of} one={one} /> : null,
                )}
              </div>
            </Surface>
            <Legend of={of} />
          </>
        ) : (
          <div class="dp-says" role="status">
            {of.reading ? <InfinitySpark /> : ''}
            <p>{of.says}</p>
          </div>
        )}
      </div>
    </div>
  );
};

/** The diagram for a language, as the way Dependencies of an item. */
export const dependenciesTool = (language: DependenciesLanguage): Tool => toolWith(language, { Dependencies });
