/* What an attribute of an entity holds, the same for a STEP file and an ifcXML file: a text, a number, a switch, or one
   of the forms below; a list of these; and null where nothing is said. */

export interface Ref {
  /** the id of another entity: 55 for #55 of a STEP file, and the id as written of an ifcXML file */
  readonly ref: string;
}
export interface Word {
  /** a word of a list, in capitals: ELEMENT */
  readonly word: string;
}
export interface Typed {
  /** a value that says what it is: IfcLengthMeasure */
  readonly type: string;
  readonly value: Value;
}
export interface Bytes {
  readonly bytes: string;
}
export interface Derived {
  readonly derived: true;
}
// oxlint-disable-next-line plicea/no-null-alias -- null is one of the values a file writes
export type Value = null | string | number | boolean | Ref | Word | Typed | Bytes | Derived | readonly Value[];

const isObject = (value: Value | undefined): value is Ref | Word | Typed | Bytes | Derived =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
export const isRef = (value: Value | undefined): value is Ref => isObject(value) && 'ref' in value;
export const isWord = (value: Value | undefined): value is Word => isObject(value) && 'word' in value;
export const isTyped = (value: Value | undefined): value is Typed => isObject(value) && 'type' in value;
export const isBytes = (value: Value | undefined): value is Bytes => isObject(value) && 'bytes' in value;
export const isDerived = (value: Value | undefined): value is Derived => isObject(value) && 'derived' in value;
export const isList = (value: Value | undefined): value is readonly Value[] => Array.isArray(value);
export const ref = (id: string): Ref => ({ ref: id });
export const word = (said: string): Word => ({ word: said });
export const valued = (type: string, value: Value): Typed => ({ type, value });

/** Every entity a value names, at any depth. */
export function refsIn(value: Value, told: (id: string) => void): void {
  if (isList(value)) {
    for (const one of value) {
      refsIn(one, told);
    }
  } else if (isRef(value)) {
    told(value.ref);
  } else if (isTyped(value)) {
    refsIn(value.value, told);
  }
}
/** Whether two values say the same. */
export function same(a: Value, b: Value): boolean {
  if (a === b) {
    return true;
  }
  if (isList(a) || isList(b)) {
    return isList(a) && isList(b) && a.length === b.length && a.every((one, at) => same(one, b[at] ?? null));
  }
  return isObject(a) && isObject(b) && JSON.stringify(a) === JSON.stringify(b);
}
/** A number without the noise of binary fractions, as 0.30000000000000004. */
export const tidy = (value: number): number => {
  const round = Number(value.toPrecision(11));
  return Math.abs(round) < 1e-10 ? 0 : round;
};
/** The numbers of a list, what is no number left out. */
export const plainNumbers = (value: Value): number[] =>
  isList(value) ? value.filter((one): one is number => typeof one === 'number') : [];
