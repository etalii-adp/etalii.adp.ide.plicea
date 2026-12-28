/* The pictures of the marks of a report, kept from one drag or hover to the next. */
import type { VNode } from 'preact';
import { useMemo } from 'preact/hooks';
import type { DrawnReport } from '../opened';

type Shown = Pick<DrawnReport, 'marks' | 'pictureFor'>;

/** Each mark of a report as it was drawn, until the marks or the pictures in them change. */
export const usePictures = (
  report: Shown | undefined,
  draw: (mark: Shown['marks'][number], index: number, address: string | undefined) => VNode,
): VNode[] | undefined =>
  useMemo(
    () => report?.marks.map((mark, index) => draw(mark, index, report.pictureFor(mark.source))),
    [report?.marks, report?.marks.map(mark => report.pictureFor(mark.source) ?? '').join('').length],
  );
