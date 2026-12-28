/* The panel beside the cube: the way to solve it, step by step, under the three phases of it. What it shows is worked out
   in steps.ts. */
import type { VNode } from 'preact';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { partsOf, type ShownPhase, type ShownStep, type Steps, useSteps } from './steps';
import type { Cubed } from './use-cube';

const Turns = ({ shown, cube }: { shown: ShownStep; cube: Cubed }): VNode => (
  <>
    {partsOf(shown, cube.made, cube.making).map((one, index) => (
      <div key={index} class="games-rubics-part">
        <span class={'games-rubics-called ' + one.part.what}>{one.called}</span>
        <span class="games-rubics-turns">
          {one.turns.map(turn => (
            <button
              key={turn.at}
              type="button"
              class={'games-rubics-turn ' + turn.state}
              title="Go to just after this turn"
              disabled={cube.locked}
              onClick={() => {
                cube.go(turn.at + 1);
              }}
            >
              {turn.turn}
            </button>
          ))}
        </span>
      </div>
    ))}
  </>
);
const StepRow = ({ shown, cube, steps }: { shown: ShownStep; cube: Cubed; steps: Steps }): VNode => {
  const open = steps.opened === shown.index;
  return (
    <li class={`games-rubics-step ${shown.state}${open ? ' open' : ''}`} {...(open ? { 'data-opened': '' } : {})}>
      <div class="games-rubics-line">
        <button
          type="button"
          class="games-rubics-title"
          aria-expanded={open}
          onClick={() => {
            steps.open(shown.index);
          }}
        >
          <i class="games-rubics-mark">{shown.state === 'done' ? ico('check') : shown.index + 1}</i>
          <span>{shown.step.title}</span>
          <small>{shown.end - shown.begin}</small>
        </button>
        <button
          type="button"
          class="ib"
          title={shown.state === 'done' ? 'Go back to before this step' : 'Play up to the end of this step'}
          disabled={cube.locked || cube.busy}
          onClick={() => {
            cube.go(shown.state === 'done' ? shown.begin : shown.end);
          }}
        >
          {ico(shown.state === 'done' ? 'undo' : 'play')}
        </button>
      </div>
      {open ? (
        <div class="games-rubics-why">
          <p>
            <b>You see</b> {shown.step.seen}
          </p>
          <Turns shown={shown} cube={cube} />
          <p>
            <b>Why it works</b> {shown.step.why}
          </p>
        </div>
      ) : null}
    </li>
  );
};
const Phase = ({ phase, cube, steps }: { phase: ShownPhase; cube: Cubed; steps: Steps }): VNode => {
  const folded = steps.folded.has(phase.phase);
  return (
    <section class={`games-rubics-phase ${phase.phase} ${phase.state}`}>
      <header>
        <button
          type="button"
          class="games-rubics-name"
          aria-expanded={!folded}
          onClick={() => {
            steps.fold(phase.phase);
          }}
        >
          <i class={folded ? '' : 'on'}>{ico('chev')}</i>
          <b>{phase.name}</b>
          <span>{phase.count ? `${phase.done} of ${phase.count} steps` : 'nothing to do'}</span>
        </button>
        <button
          type="button"
          class="ib"
          title={phase.state === 'done' ? 'Go back to before this phase' : 'Play this phase'}
          disabled={cube.locked || cube.busy || !phase.count}
          onClick={() => {
            cube.go(phase.state === 'done' ? phase.begin : phase.end);
          }}
        >
          {ico(phase.state === 'done' ? 'undo' : 'play')}
        </button>
      </header>
      <div class="games-rubics-bar">
        <i style={{ width: `${phase.count ? (phase.done / phase.count) * 100 : 100}%` }} />
      </div>
      {folded
        ? null
        : phase.stages.map(stage => (
            <div key={stage.index} class="games-rubics-stage">
              <h4>
                {stage.name}
                <small>{stage.goal}</small>
              </h4>
              {stage.steps.length ? (
                <ol>
                  {stage.steps.map(one => (
                    <StepRow key={one.index} shown={one} cube={cube} steps={steps} />
                  ))}
                </ol>
              ) : (
                <p class="games-rubics-luck">Right already: no turn is needed.</p>
              )}
            </div>
          ))}
    </section>
  );
};
export const StepsPanel = ({ cube }: { cube: Cubed }): VNode => {
  const steps = useSteps(cube);
  const { solution } = cube.course;
  if (!solution.steps.length) {
    return (
      <aside class="games-rubics-side none">
        <i>{ico(solution.fault ? 'puzzle' : 'sparkle')}</i>
        <b>{solution.fault ? 'This cube cannot be solved' : 'The cube is solved'}</b>
        <p>
          {solution.fault
            ? 'No turns lead to a cube like this one. The Problems say what is wrong with it.'
            : 'Scramble it, or turn a layer with the mouse, and the steps to solve it show here.'}
        </p>
      </aside>
    );
  }
  return (
    <aside class="games-rubics-side">
      <h3>
        How to solve it
        <small>
          {solution.steps.length} steps, {solution.turns.length} turns
        </small>
      </h3>
      <div class="games-rubics-list" ref={steps.list}>
        {steps.phases.map(phase => (
          <Phase key={phase.phase} phase={phase} cube={cube} steps={steps} />
        ))}
      </div>
    </aside>
  );
};
