/* The layers of a drawing that are not drawn again while something else changes: what lies still, a text that is typed
   new, what is moved, and the lines that follow it. */
import { type ComponentChild, type FunctionComponent, type VNode, h } from 'preact';
import { useMemo } from 'preact/hooks';
import type { DeepReadonly } from '../../../../../../core/client/portal/tool/kit';
import type { ScribblesObject } from '../../document';
import { type Among, amongOf, overlaid } from '../../format/geometry';
import { sizedBy } from '../../format/geometry/erased';
import type { Typed } from '../objects';
import { measure } from '../objects/letters';

/* the component that draws objects, which the template hands over */
type Objects = FunctionComponent<{
  objects: ReadonlyArray<DeepReadonly<ScribblesObject>>;
  among?: Among | undefined;
  typed?: Typed | undefined;
}>;

/* what the layers hold: the objects under and over the ones that move, all of them, and what is typed, moved or follows */
interface Layers {
  below: ReadonlyArray<DeepReadonly<ScribblesObject>>;
  above: ReadonlyArray<DeepReadonly<ScribblesObject>>;
  all: Among;
  into: Typed | undefined;
  typing: { object: ScribblesObject; fresh?: unknown; typed: Typed } | null;
  trail: readonly ScribblesObject[] | null;
  up: { anew?: ReadonlySet<string> | undefined } | null;
}

/** Each layer as it was drawn, until what is on it is another. */
export function useLayers(
  Objects: Objects,
  { below, above, all, into, typing, trail, up }: Layers,
): Record<'drawing' | 'fresh' | 'moving' | 'follows', ComponentChild> {
  const drawing = useMemo(() => h(Objects, { objects: below, among: all, typed: into }), [below, all, into]);
  const fresh = useMemo(
    () =>
      typing?.fresh
        ? h(Objects, { objects: sizedBy([typing.object], measure), among: all, typed: typing.typed })
        : null,
    [typing, all],
  );
  const moving = useMemo(() => h(Objects, { objects: above, among: all }), [above, all]);
  /* the lines that follow the layer, as the change makes them now, between what is on the layer as it makes that */
  const follows = useMemo(() => {
    if (!up?.anew || !trail) {
      return null;
    }
    const lines = trail.filter(object => up.anew?.has(object.id));
    return h(Objects, { objects: lines, among: overlaid(amongOf(trail), all) });
  }, [up, trail, all]);
  return { drawing, fresh, moving, follows };
}

/* An object as it was drawn, until it, the text typed in it or an object an end of it is on is another one. */
export function useDrawn(
  object: DeepReadonly<ScribblesObject>,
  among: Among,
  typed: Typed | undefined,
  draw: () => VNode | null,
): VNode | null {
  const [from, to] =
    object.type === 'line'
      ? [object.from.object && among.get(object.from.object), object.to.object && among.get(object.to.object)]
      : [undefined, undefined];
  return useMemo(draw, [object, from, to, typed]);
}
