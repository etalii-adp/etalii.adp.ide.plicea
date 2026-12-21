/* The shape each kind of node is drawn as, as the standalone IDE draws them (etalii.adp
   definitions/diagrams/agent-behavior-modelling.md, "Notation"): a composite a superellipse of exponent 4, a wrapper a
   hexagon, a Check a pill, a Do a box, an Ask the user a parallelogram, and a Delegate a diode: a box whose right side
   is a point, with a bar across it, as a hand-over. Each is an svg path within a box of the size given, a little inside
   it so that its stroke shows whole. Nothing here draws. */
import { familyOf } from '../format/kinds';

const f = (value: number): string => value.toFixed(1);

/* a superellipse |x/a|^4 + |y/b|^4 = 1, as a closed path of many short lines */
function superellipse(width: number, height: number, inset: number): string {
  const [a, b, cx, cy] = [width / 2, height / 2, width / 2 + inset, height / 2 + inset];
  const points: string[] = [];
  for (let step = 0; step < 72; step++) {
    const angle = (step / 72) * Math.PI * 2;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const x = cx + a * Math.sign(cos) * Math.abs(cos) ** 0.5;
    const y = cy + b * Math.sign(sin) * Math.abs(sin) ** 0.5;
    points.push(`${f(x)} ${f(y)}`);
  }
  return `M${points.join('L')}Z`;
}

/* the outline of a node of a kind, in a box of a width and a height */
export function shapeOf(kind: string, width: number, height: number): string {
  const [w, h, i] = [width - 1, height - 1, 0.5];
  const family = familyOf(kind);
  if (family === 'composite') {
    return superellipse(w, h, i);
  }
  if (family === 'decorator') {
    const cut = 14;
    return `M${f(i + cut)} ${f(i)}H${f(w - cut + i)}L${f(w + i)} ${f(h / 2 + i)}L${f(w - cut + i)} ${f(h + i)}H${f(i + cut)}L${f(i)} ${f(h / 2 + i)}Z`;
  }
  if (kind === 'check') {
    const r = h / 2;
    return `M${f(i + r)} ${f(i)}H${f(w - r + i)}A${f(r)} ${f(r)} 0 0 1 ${f(w - r + i)} ${f(h + i)}H${f(i + r)}A${f(r)} ${f(r)} 0 0 1 ${f(i + r)} ${f(i)}Z`;
  }
  if (kind === 'ask') {
    const skew = 14;
    return `M${f(i + skew)} ${f(i)}H${f(w + i)}L${f(w - skew + i)} ${f(h + i)}H${f(i)}Z`;
  }
  if (kind === 'delegate') {
    const point = 16;
    return `M${f(i)} ${f(i)}H${f(w - point + i)}L${f(w + i)} ${f(h / 2 + i)}L${f(w - point + i)} ${f(h + i)}H${f(i)}ZM${f(w - point + i)} ${f(i)}V${f(h + i)}`;
  }
  /* a Do: a box with corners a little round */
  return `M${f(i + 3)} ${f(i)}H${f(w - 3 + i)}Q${f(w + i)} ${f(i)} ${f(w + i)} ${f(i + 3)}V${f(h - 3 + i)}Q${f(w + i)} ${f(h + i)} ${f(w - 3 + i)} ${f(h + i)}H${f(i + 3)}Q${f(i)} ${f(h + i)} ${f(i)} ${f(h - 3 + i)}V${f(i + 3)}Q${f(i)} ${f(i)} ${f(i + 3)} ${f(i)}Z`;
}
