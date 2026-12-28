/* What the page of Rubics Cube solver looks like: the cube, the bar under it, and beside it the way to solve it. What it
   works out is in opened.ts and use-cube.ts. */
import { nth } from '../../../../../core/platform/present';
import type { VNode } from 'preact';
import type { Shown } from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import type { ToolDocument } from '../document';
import { STAGES } from '../model/solution';
import { Bar, Way } from './bar.tsx';
import { viewWith } from './opened';
import { StepsPanel } from './steps.tsx';
import { type Cubed, useCube } from './use-cube';

const Now = ({ cube }: { cube: Cubed }): VNode | null => {
  const step = cube.course.solution.steps[cube.at];
  return step && cube.made < cube.course.solution.turns.length ? (
    <div class="games-rubics-now">
      <small>{nth(STAGES, step.stage).name}</small>
      <b>{step.title}</b>
    </div>
  ) : (
    <div class="games-rubics-now">
      <small>{cube.course.solution.fault ? 'Not a real cube' : 'Rubics Cube'}</small>
      <b>{cube.course.solution.fault ? 'Look at the Problems' : 'Solved'}</b>
    </div>
  );
};
export const View = (shown: Shown<ToolDocument>): VNode => {
  const cube = useCube(shown);
  return (
    <div class="tool games-rubics">
      <div class="games-rubics-main">
        <div class="games-rubics-room" ref={cube.room}>
          <Now cube={cube} />
          <div class="games-rubics-looks">
            <button type="button" class={'ib' + (cube.open ? ' on' : '')} aria-pressed={cube.open} title="Unfold the cube, to see all six faces" onClick={cube.unfold}>
              {ico('unfold')}
            </button>
            <button type="button" class={'ib' + (cube.lights ? ' on' : '')} aria-pressed={cube.lights} title="Light up the pieces a step is about" onClick={cube.light}>
              {ico('eye')}
            </button>
            <button type="button" class="ib" title="Look at it as in the beginning" onClick={cube.home}>
              {ico('cube')}
            </button>
          </div>
          {cube.note ? <p class="games-rubics-note">{cube.note}</p> : null}
          <p class="games-rubics-help">Drag a layer to turn it. Drag beside the cube to look around it.</p>
        </div>
        <Way cube={cube} />
        <Bar cube={cube} />
      </div>
      <StepsPanel cube={cube} />
    </div>
  );
};
export const view = viewWith({ View });
