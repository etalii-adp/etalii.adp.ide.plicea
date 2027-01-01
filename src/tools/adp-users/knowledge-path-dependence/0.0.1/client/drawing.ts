/* What every part of the drawing of a path dependency graph takes, and how it says what it says. */
import type { DeepReadonly } from '../../../../../core/client/portal/tool/kit';
import type { PathWay } from '../document';
import { stepNamed, wayNamed, whole } from '../format/operations';
import { differs } from '../format/route';
import { DOORS, VERDICTS } from '../format/words';
import type { PathGestures } from './handling/gestures';
import type { PathShown } from './opened';
import type { PathDrawn } from './drawn';
import type { PathState } from './use-path';

export interface Drawing {
  readonly shown: PathShown;
  readonly state: PathState;
  readonly drawn: PathDrawn;
  readonly gestures: PathGestures;
}

/** The classes of a way: what the values say of it, whether it is still to come, and whether it is out of reach. */
export function lookOf({ drawn: { result }, state }: Drawing, way: DeepReadonly<PathWay>, at: number): string {
  const verdict = result.ways.get(way.id)?.verdict ?? 'shut';
  return [
    verdict,
    way.happened === 'unknown' ? 'future' : '',
    result.reached.has(way.from) ? '' : 'away',
    differs(way, verdict) ? 'differs' : '',
    state.selecting.on(`w.${at}`) ? 'on' : '',
  ]
    .filter(Boolean)
    .join(' ');
}
/** What the pointer reads of a door. */
export function doorSaid({ drawn: { doc, result } }: Drawing, way: DeepReadonly<PathWay>): string {
  const now = result.ways.get(way.id);
  const lines = [wayNamed(doc, way), `What happened: ${DOORS[way.happened].label.toLowerCase()}`];
  if (now) {
    lines.push(
      `With these values: ${VERDICTS[now.verdict].toLowerCase()} (pull ${way.pull}, against ${whole(now.against)})`,
    );
  }
  if (way.note) {
    lines.push(way.note);
  }
  return lines.join('\n');
}
/** What the pointer reads of a step and of what holds the path. */
export const stepSaid = (
  { drawn: { result } }: Drawing,
  step: { id: string; name: string; note?: string | undefined },
): string =>
  [step.name, `Gravity here: ${whole(result.gravity.get(step.id) ?? 0)}`, step.note].filter(Boolean).join('\n');
export const holdSaid = (
  { drawn: { doc } }: Drawing,
  hold: { name: string; step: string; strength: number; note?: string | undefined },
): string =>
  [hold.name, `Holds with ${hold.strength} from ${stepNamed(doc, hold.step)} on`, hold.note].filter(Boolean).join('\n');
