/* What this page does on a sheet that is shared with others, told to them (spec 102): its pointer, where it looks, and
   whom it follows; and where what they selected shows. */
import type { Drawing } from './form';
import { stepKey } from './names';
import { zoomOf } from './pointing';
import { middleOf, onPlane } from '../../../../../../core/client/portal/tool/kit';

/** Tells the others where the pointer of this page is. */
export function pointed({ plane, shared, shown }: Drawing, event: PointerEvent): void {
  if (shared && plane.current) {
    shown.together?.report({ pointer: onPlane(plane.current, { x: event.clientX, y: event.clientY }) });
  }
}

/** Tells the others that the pointer of this page left the sheet. */
export function away({ shared, shown }: Drawing): void {
  if (shared) {
    shown.together?.report({ pointer: null });
  }
}

/** Tells the others what this page looks at, once its surface has moved. */
export function looked({ plane, shared, shown }: Drawing): void {
  if (!shared) {
    return;
  }
  requestAnimationFrame(() => {
    const surface = plane.current?.closest<HTMLElement>('.surf');
    const view = surface && middleOf(surface);
    if (view) {
      shown.together?.report({ view });
    }
  });
}

/** Stops following another: a page that moves its surface itself follows no one. */
export function unfollow({ shared, shown }: Drawing, event: PointerEvent): void {
  if (shared?.following && !(event.target as Element).closest('.co-row')) {
    shown.together?.follow(null);
  }
}

/** The box of what another selected, where it shows. */
export function boxOf(
  { plane }: Drawing,
  key: string,
): { x: number; y: number; width: number; height: number } | undefined {
  const element = plane.current?.querySelector(`[data-el="${stepKey(key)}"]`);
  if (!element || !plane.current) {
    return undefined;
  }
  const outer = plane.current.getBoundingClientRect();
  const rect = element.getBoundingClientRect();
  const zoom = zoomOf(plane.current);
  return {
    x: (rect.left - outer.left) / zoom,
    y: (rect.top - outer.top) / zoom,
    width: rect.width / zoom,
    height: rect.height / zoom,
  };
}
