/* How high something is drawn, told again as it changes. */
import type { RefObject } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';

/** How high an element is that takes the ref. */
export function useHeight(): readonly [RefObject<HTMLDivElement | null>, number] {
  const room = useRef<HTMLDivElement>(null);
  const [height, tell] = useState(600);
  useLayoutEffect(() => {
    const at = room.current;
    if (!at) {
      return undefined;
    }
    const measured = (): void => {
      tell(at.clientHeight);
    };
    measured();
    const sizes = new ResizeObserver(measured);
    sizes.observe(at);
    return () => {
      sizes.disconnect();
    };
  }, []);
  return [room, height];
}
