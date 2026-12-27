/* What the History view of a repository looks like: the picture, over it the types of the files, the day and the commit
   that was played last, and below it Play and Pause, the timeline with how busy each part of it was, the speed, and the
   ways to look at the picture. Everything this draws is worked out in opened.ts (useHistory). */
import type { VNode } from 'preact';
import type { Item, ToolHost } from '../../../../../core/client/common/tool/kit';
import { StatusNote } from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { SPEEDS } from '../model/history';
import { BARS, COLOURED, type HistoryView, type Legend as LegendOf } from './opened';
import { useHistory } from './use-history';
import { viewWith } from './view-with';
import { MODES } from './stage';

const Legend = ({ of, legend }: { of: HistoryView; legend: LegendOf }): VNode => (
  <div class="gh-legend">
    <select
      class="in"
      aria-label="Colour files by"
      title="What the files are coloured by"
      value={of.by}
      onChange={event => {
        of.colourBy(event.currentTarget.value === 'person' ? 'person' : 'type');
      }}
    >
      {COLOURED.map(({ by, label }) => (
        <option key={by} value={by}>
          {label}
        </option>
      ))}
    </select>
    <ul aria-label={of.by === 'person' ? 'Contributors who changed files last' : 'File types'}>
      {legend.rows.map(({ name, count, colour }) => (
        <li
          key={name}
          onPointerEnter={() => {
            of.only(name);
          }}
          onPointerLeave={() => {
            of.only(undefined);
          }}
        >
          <i class="gh-dot" style={{ background: colour }} />
          <span class="gh-group" title={name}>
            {name}
          </span>
          <span class="gh-count">{count.toLocaleString('en')}</span>
        </li>
      ))}
      {legend.others ? (
        <li class="gh-rest">
          <span class="gh-group">Others</span>
          <span class="gh-count">{legend.others.toLocaleString('en')}</span>
        </li>
      ) : null}
      {legend.unknown ? (
        <li class="gh-rest">
          <span class="gh-group">{legend.learning ? 'Still reading' : 'Not known'}</span>
          <span class="gh-count">{legend.unknown.toLocaleString('en')}</span>
        </li>
      ) : null}
    </ul>
  </div>
);

const Timeline = ({ of }: { of: HistoryView }): VNode => (
  <div class="gh-time">
    <svg class="gh-busy" viewBox={`0 0 ${BARS} 1`} preserveAspectRatio="none" aria-hidden="true">
      {of.bars.map((bar, at) =>
        bar ? (
          <rect
            key={at}
            class={at / BARS <= of.place / 1000 ? 'past' : ''}
            x={at}
            y={1 - bar}
            width={0.8}
            height={bar}
          />
        ) : null,
      )}
    </svg>
    <input
      type="range"
      min={0}
      max={1000}
      step={1}
      value={Math.round(of.place)}
      disabled={!of.course?.total}
      style={{ '--gh-place': `${of.place / 10}%` }}
      aria-label="Timeline"
      aria-valuetext={of.day}
      onInput={event => {
        of.slide(Number(event.currentTarget.value));
      }}
    />
  </div>
);

const Bar = ({ of }: { of: HistoryView }): VNode => (
  <div class="gh-bar" role="toolbar" aria-label="History">
    <div class="gh-row">
      <button
        type="button"
        class="btn pri gh-play"
        disabled={!of.course?.total}
        title={of.playing ? 'Pause (Space)' : of.atEnd ? 'Play from the first commit (Space)' : 'Play (Space)'}
        onClick={of.toggle}
      >
        {ico(of.playing ? 'pause' : 'play')}
        {of.playing ? 'Pause' : 'Play'}
      </button>
      <Timeline of={of} />
      <output class="gh-day">{of.day}</output>
    </div>
    <div class="gh-row gh-ways">
      <div class="gh-modes" role="group" aria-label="View">
        {MODES.map(({ mode, label, icon, title }) => (
          <button
            key={mode}
            type="button"
            class={'btn' + (of.mode === mode ? ' on' : '')}
            aria-pressed={of.mode === mode}
            title={title}
            onClick={() => {
              of.look(mode);
            }}
          >
            {ico(icon)}
            {label}
          </button>
        ))}
      </div>
      <label class="gh-speed">
        Speed
        <select
          class="in"
          value={String(of.speed)}
          disabled={!of.course?.total}
          onChange={event => {
            of.setSpeed(Number(event.currentTarget.value));
          }}
        >
          {SPEEDS.map(({ days, label }) => (
            <option key={days} value={String(days)}>
              {label}
            </option>
          ))}
        </select>
      </label>
    </div>
  </div>
);

export const History = ({ item, host }: { item: Item; host: ToolHost }): VNode => {
  const of = useHistory({ item, host });
  return (
    <div class="tool gh" ref={of.keys} data-reading={of.reading} data-playing={of.playing}>
      <div class="gh-stage">
        <canvas
          class="gh-canvas"
          tabIndex={0}
          role="img"
          aria-label={of.said}
          ref={of.canvas}
          onPointerDown={of.press}
          onPointerMove={of.over}
          onWheel={of.wheel}
          onContextMenu={of.menu}
          onDblClick={of.double}
        />
        {of.legend ? <Legend of={of} legend={of.legend} /> : null}
        {of.course?.total ? (
          <div class="gh-now">
            <span class="gh-files">{`${of.files.toLocaleString('en')} ${of.files === 1 ? 'file' : 'files'}`}</span>
            {of.latest ? (
              <span class="gh-commit" title={of.latest.subject}>
                <b>{of.latest.author}</b> {of.latest.subject}
              </span>
            ) : null}
          </div>
        ) : null}
        {of.refused ? <StatusNote>{of.refused}</StatusNote> : null}
        {of.reading && !of.refused ? (
          <p class="gh-reading" role="status">
            Reading the history
          </p>
        ) : null}
      </div>
      <Bar of={of} />
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ History });
