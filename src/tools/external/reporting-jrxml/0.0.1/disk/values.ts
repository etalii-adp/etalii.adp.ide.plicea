/* The ids of a report's items: JasperReports writes a uuid on each, and an id of Plicea is a uuid as well, written with
   25 letters and digits (src/core/platform/ids.ts). So one is the other, and an item keeps the id its report gave it. */
import { newShortGuid } from '../../../../../core/platform/ids';

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export const isUuid = (text: string): boolean => UUID.test(text);
/** The id of Plicea a uuid is. */
export const idOfUuid = (uuid: string): string =>
  BigInt(`0x${uuid.replace(/-/g, '')}`)
    .toString(36)
    .padStart(25, '0');
/** The uuid an id of Plicea is. */
export function uuidOf(id: string): string {
  let all = 0n;
  for (const letter of id) {
    all = all * 36n + BigInt(Number.parseInt(letter, 36));
  }
  const hex = all.toString(16).padStart(32, '0');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}
export const newUuid = (): string => uuidOf(newShortGuid());
