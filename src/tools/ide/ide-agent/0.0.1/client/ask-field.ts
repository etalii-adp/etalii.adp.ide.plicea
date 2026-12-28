/* How high the field is that a question is typed in (Peter, 2026-12-28): as high as its lines, from two of them up to
   a part of the window, after which it scrolls. */
import type { RefObject } from 'preact';
import { useCallback, useLayoutEffect, useRef } from 'preact/hooks';

/* the part of the window the field takes at most, so that the conversation stays in sight */
const MOST = 0.4;

/** Keeps a field as high as what is typed in it. The answer is its ref: it is measured each time the window is drawn,
    which is each time something is typed or taken away, and when the window takes another size. */
export function useAskField(): RefObject<HTMLTextAreaElement | null> {
  const ref = useRef<HTMLTextAreaElement>(null);
  const measured = useRef('');
  const measure = useCallback((): void => {
    const field = ref.current;
    const [box, around] = [field?.parentElement, field?.closest('.ag')];
    if (!field?.clientWidth || !box || !around) {
      return;
    }
    const now = `${field.clientWidth} ${around.clientHeight} ${field.value}`;
    if (now === measured.current) {
      return;
    }
    /* the box keeps its height while the field is measured, or the conversation over it would move with it */
    const top = field.scrollTop;
    box.style.height = `${box.offsetHeight}px`;
    field.style.height = '0';
    const lines = field.scrollHeight + field.offsetHeight - field.clientHeight;
    field.style.height = `${Math.min(lines, Math.round(around.clientHeight * MOST))}px`;
    box.style.height = '';
    field.scrollTop = top;
    measured.current = `${field.clientWidth} ${around.clientHeight} ${field.value}`;
  }, []);

  useLayoutEffect(measure);
  useLayoutEffect(() => {
    const around = ref.current?.closest('.ag');
    if (!around) {
      return;
    }
    const sizes = new ResizeObserver(measure);
    sizes.observe(around);
    return () => {
      sizes.disconnect();
    };
  }, [measure]);
  return ref;
}
