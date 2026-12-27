/* The lengths of a report definition: a number with its unit, as 2.5cm or 1in, read into points and written back in
   the unit the file uses. */
const POINTS: Readonly<Record<string, number>> = { in: 72, cm: 72 / 2.54, mm: 72 / 25.4, pt: 1, pc: 12 };
const LENGTH = /^\s*(-?(?:\d+(?:\.\d*)?|\.\d+))\s*(in|cm|mm|pt|pc)\s*$/i;
/** A length in points; undefined where it cannot be read as one. */
export function pointsOf(text: string | undefined): number | undefined {
  const found = LENGTH.exec(text ?? '');
  return found ? Number(found[1]) * (POINTS[(found[2] ?? '').toLowerCase()] ?? 1) : undefined;
}
/** The unit a length is in. */
export const unitOf = (text: string | undefined): string | undefined => LENGTH.exec(text ?? '')?.[2]?.toLowerCase();
/** So many points as a length in a unit, as precise as a pointer places. */
export const lengthOf = (points: number, unit: string): string =>
  `${Number((points / (POINTS[unit] ?? 72)).toFixed(unit === 'in' ? 4 : unit === 'cm' ? 3 : 2))}${unit}`;
