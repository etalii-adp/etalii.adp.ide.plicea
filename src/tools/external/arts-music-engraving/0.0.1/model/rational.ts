/* A moment of music, or a length of one, as a fraction of a whole note, kept exact: a triplet's third is a third. */
export interface Rational {
  readonly n: number;
  readonly d: number;
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a) || 1);
export const rational = (n: number, d = 1): Rational => {
  if (d < 0) {
    [n, d] = [-n, -d];
  }
  const g = gcd(n, d);
  return { n: n / g, d: d / g };
};
export const ZERO = rational(0);
/* the sums and products of music are mostly of a length and nothing, or of one and a whole, or of equal parts:
   those are made without looking for a divisor */
export const add = (a: Rational, b: Rational): Rational =>
  b.n === 0 ? a : a.n === 0 ? b : a.d === b.d ? rational(a.n + b.n, a.d) : rational(a.n * b.d + b.n * a.d, a.d * b.d);
export const sub = (a: Rational, b: Rational): Rational => rational(a.n * b.d - b.n * a.d, a.d * b.d);
export const mul = (a: Rational, b: Rational): Rational =>
  b.n === 1 && b.d === 1 ? a : a.n === 1 && a.d === 1 ? b : rational(a.n * b.n, a.d * b.d);
export const div = (a: Rational, b: Rational): Rational => rational(a.n * b.d, a.d * b.n);
export const compare = (a: Rational, b: Rational): number => a.n * b.d - b.n * a.d;
export const same = (a: Rational, b: Rational): boolean => compare(a, b) === 0;
export const max = (a: Rational, b: Rational): Rational => (compare(a, b) >= 0 ? a : b);
export const value = (a: Rational): number => a.n / a.d;
export const text = (a: Rational): string => (a.d === 1 ? `${a.n}` : `${a.n}/${a.d}`);
