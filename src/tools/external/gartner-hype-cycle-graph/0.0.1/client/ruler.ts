import { useZoom } from '../../../../../core/client/common/tool/kit';

/* how wide a year on the ruler has to be for each year to be said, in pixels as it is seen */
const YEAR = 44;

/* what Ruler shows, worked out before it is drawn */
export function useRuler({
  first,
  count,
  at,
  width,
}: {
  first: number;
  count: number;
  at: (month: number) => number;
  width: number;
}): { zoom: number; every: number; first: number; count: number; at: (month: number) => number; width: number } {
  const zoom = useZoom();
  const wide = (at(first + 1) - at(first)) * zoom;
  /* where the years are too close to each be said, every second, fifth or tenth is */
  const every = [1, 2, 5, 10].find(years => years * 12 * wide >= YEAR) ?? 20;
  return { zoom, every, first, count, at, width };
}
