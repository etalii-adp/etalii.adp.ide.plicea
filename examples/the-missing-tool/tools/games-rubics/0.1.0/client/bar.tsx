/* The bar under the cube: mixing and solving it, going through the solution turn by turn, and the speed. */
import type { VNode } from 'preact';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { FASTEST, slideOf, SLOWEST, speedOf, speedSaid } from './bar';
import { phasesOf } from './steps';
import type { Cubed } from './use-cube';

export const Way = ({ cube }: { cube: Cubed }): VNode | null => {
  const count = cube.course.solution.turns.length;
  if (!count) {
    return null;
  }
  return (
    <div class="games-rubics-way">
      <div class="games-rubics-parts" aria-hidden="true">
        {phasesOf(cube).map(one => (
          <span key={one.phase} class={one.phase} style={{ flexGrow: one.end - one.begin }}>
            <i style={{ width: `${one.end > one.begin ? Math.max(0, Math.min(1, (cube.made - one.begin) / (one.end - one.begin))) * 100 : 0}%` }} />
            {one.end > one.begin ? <em>{one.name}</em> : null}
          </span>
        ))}
      </div>
      <input
        type="range"
        min={0}
        max={count}
        step={1}
        value={cube.made}
        disabled={cube.locked}
        aria-label="How many turns of the solution are made"
        onChange={event => {
          cube.go(Number(event.currentTarget.value));
        }}
      />
    </div>
  );
};
export const Bar = ({ cube }: { cube: Cubed }): VNode => {
  const { locked, busy, made } = cube;
  const count = cube.course.solution.turns.length;
  const still = locked || busy;
  return (
    <div class="games-rubics-controls">
      <button type="button" class="btn" disabled={still} onClick={cube.scramble}>
        {ico('wand')}Scramble
      </button>
      <span class="games-rubics-gap" />
      <button type="button" class="ib" title="To the beginning of the solution" disabled={still || !made} onClick={() => {
        cube.go(0);
      }}>
        {ico('reset')}
      </button>
      <button type="button" class="ib" title="One turn back" disabled={still || !made} onClick={() => {
        cube.go(made - 1);
      }}>
        {ico('undo')}
      </button>
      {busy ? (
        <button type="button" class="btn games-rubics-stop" onClick={cube.stop} disabled={locked}>
          {ico('stop')}Stop
        </button>
      ) : (
        <button type="button" class="btn pri" disabled={locked || made >= count} onClick={() => {
          cube.go(count);
        }}>
          {ico('play')}Solve
        </button>
      )}
      <button type="button" class="ib" title="One turn on" disabled={still || made >= count} onClick={() => {
        cube.go(made + 1);
      }}>
        {ico('redo')}
      </button>
      <span class="games-rubics-count">{count ? `${made} / ${count}` : ''}</span>
      <span class="games-rubics-gap" />
      <label class="games-rubics-speed" title="How fast the cube turns">
        {ico('gauge')}Speed
        <input
          type="range"
          min={SLOWEST}
          max={FASTEST}
          step={0.05}
          value={slideOf(cube.speed)}
          onInput={event => {
            cube.hasten(speedOf(Number(event.currentTarget.value)));
          }}
        />
        <output>{speedSaid(cube.speed)}</output>
      </label>
    </div>
  );
};
