/* The small signs the views of an evaluation share: what a passage does for a target, a goal's own drawing, and how much
   of something is of each. */
import type { VNode } from 'preact';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import type { Verdict } from '../format/weighing';
import { DIRECTION_NAMES, type Sum } from '../format/weighing';
import { targetSaid } from '../format/goals';
import { DIRECTIONS } from '../disk/values';
import { SIGNS } from './ways';
import { drawingOf } from './goal-icons';

export const GoalIcon = ({ goal }: { goal: number }): VNode => (
  <svg class="sdg-goal" viewBox="0 0 16 16" aria-hidden="true" dangerouslySetInnerHTML={{ __html: drawingOf(goal) }} />
);
/** What is of each direction, as a line in their colours. */
export const Share = ({ sum }: { sum: Sum }): VNode => (
  <u class="sdg-share">
    {DIRECTIONS.filter(one => sum.of[one]).map(one => (
      <i key={one} class={`d-${one}`} style={`flex:${sum.of[one]}`} />
    ))}
  </u>
);
/** A verdict as a chip with the number of its target. */
export const Chip = ({ verdict, on, pick }: { verdict: Verdict; on: boolean; pick: () => void }): VNode => (
  <button
    type="button"
    class={`sdg-chip d-${verdict.direction}${verdict.proposed ? ' proposed' : ''}${on ? ' on' : ''}`}
    data-el={`v:${verdict.id}`}
    title={`${DIRECTION_NAMES[verdict.direction]} ${targetSaid(verdict.target)}${verdict.proposed ? ', proposed' : ''}`}
    onClick={event => {
      event.stopPropagation();
      pick();
    }}
  >
    {ico(SIGNS[verdict.direction].icon)}
    {verdict.target}
  </button>
);
