/* The numbers SNMP names things by: 1.3.6.1.2.1.1.5.0, without a dot before it. */

/** The parts of a number; undefined where a text is none. */
export function partsOf(oid: string): number[] | undefined {
  const trimmed = oid.trim().replace(/^\./, '');
  if (!/^\d+(?:\.\d+)*$/.test(trimmed)) {
    return undefined;
  }
  const parts = trimmed.split('.').map(Number);
  return parts.length <= 128 && parts.every(part => part <= 0xffffffff) ? parts : undefined;
}
/** A number as it is written here; undefined where a text is none. */
export const oidOf = (text: string): string | undefined => partsOf(text)?.join('.');
export const isOid = (text: string): boolean => partsOf(text) !== undefined;
/** The order SNMP walks in: part by part, as numbers. */
export function compareOids(a: string, b: string): number {
  const first = a.split('.');
  const second = b.split('.');
  for (let at = 0; at < Math.min(first.length, second.length); at++) {
    const by = Number(first[at]) - Number(second[at]);
    if (by) {
      return by;
    }
  }
  return first.length - second.length;
}
/** Whether a number is under another, or is it. */
export const isUnder = (oid: string, root: string): boolean => oid === root || oid.startsWith(`${root}.`);
/** What a number has after another it is under. */
export const after = (oid: string, root: string): string => oid.slice(root.length + 1);
export const parentOf = (oid: string): string => oid.slice(0, Math.max(0, oid.lastIndexOf('.')));
