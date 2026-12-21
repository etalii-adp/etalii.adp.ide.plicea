/* Designer of an analysis view */
export interface DashboardDocument {
  /* where it reads from and how fresh it is */
  note: string;
  /* the three figures at the top: label, value, note */
  k: Array<[label: string, value: string, note: string]>;
  /* the line chart: title, unit, the name of the second line, and the level and swing of the curve */
  lt: string;
  lu: string;
  l2: string;
  base: number;
  amp: number;
  /* the bar chart: title and bars */
  bt: string;
  bars: Array<[label: string, value: number]>;
}
