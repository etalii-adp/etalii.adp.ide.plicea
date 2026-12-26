/* What view.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */
import type { DeepReadonly } from '../../../../../core/client/common/tool/kit';
import type { DashboardDocument } from '../document';

/* what Dashboard is drawn with (useDashboard) */
export type DrawnDashboard =
  | {
      stop: 0;
    }
  | {
      stop: 1;
      doc: DeepReadonly<DashboardDocument>;
      actual: number[];
      compared: number[];
      hourX: (i: number) => number;
      valueY: (value: number) => number;
      points: (values: number[]) => string;
      ticks: number[];
      longestBar: number;
    };

/* what Dashboard shows and what its events do, worked out before it is drawn; ${tag} says which of its returns it reached */
export function useDashboard({ doc }: { doc: DeepReadonly<DashboardDocument> | null }): DrawnDashboard {
  if (!doc) {
    return { stop: 0 as const };
  }
  /* the two lines of the chart, hour by hour: the actual one, and the one it is compared with */
  const actual: number[] = [];
  const compared: number[] = [];
  for (let i = 0; i <= 24; i++) {
    const wave = Math.sin(((i - 9) / 24) * 2 * Math.PI);
    actual.push(doc.base + doc.amp * wave * 0.62 + Math.sin(i * 2.3) * doc.amp * 0.09);
    compared.push(doc.base + doc.amp * wave * 0.58);
  }
  const lowest = Math.floor(Math.min(...actual, ...compared) / 50) * 50;
  const highest = Math.ceil(Math.max(...actual, ...compared) / 50) * 50;
  const hourX = (i: number) => 46 + i * (580 / 24);
  const valueY = (value: number) => 190 - ((value - lowest) / (highest - lowest)) * 172;
  const points = (values: number[]) =>
    values.map((value, i) => `${hourX(i).toFixed(1)},${valueY(value).toFixed(1)}`).join(' ');
  const ticks = [0, 1, 2, 3, 4].map(tick => lowest + ((highest - lowest) * tick) / 4);
  const longestBar = Math.max(...doc.bars.map(bar => bar[1]));
  return { stop: 1 as const, doc, actual, compared, hourX, valueY, points, ticks, longestBar };
}
