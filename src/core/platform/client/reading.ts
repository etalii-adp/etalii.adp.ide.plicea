/* What the client/reads.ts of the tools share. Each tool says what keeps it from reading a document that is JSON: the
   first member that is not what the tool reads, by its path in the document and in words, or nothing. A member the
   tool does not know is no fault; it is kept as it is. */

/* what is wrong with a document, or undefined where nothing is */
export type Fault = string;

export const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/* the first fault of several */
export const first = (...faults: Array<Fault | undefined>): Fault | undefined =>
  faults.find(fault => fault !== undefined);
/* what is not there, and what is not what is read */
export const missing = (path: string): string => `${path} is missing`;
export const not = (path: string, what: string): string => `${path} is not ${what}`;
/* a member that has to be there */
export const needed = (
  value: unknown,
  path: string,
  check: (value: unknown, path: string) => Fault | undefined,
): Fault | undefined => (value === undefined ? missing(path) : check(value, path));
/* a member that may be left out */
export const maybe = (
  value: unknown,
  path: string,
  check: (value: unknown, path: string) => Fault | undefined,
): Fault | undefined => (value === undefined ? undefined : check(value, path));

export const text = (value: unknown, path: string): Fault | undefined =>
  typeof value === 'string' ? undefined : not(path, 'a text');
export const flag = (value: unknown, path: string): Fault | undefined =>
  typeof value === 'boolean' ? undefined : not(path, 'true or false');
export const number = (value: unknown, path: string): Fault | undefined =>
  isNumber(value) ? undefined : not(path, 'a number');
/* a number from 0 to 1 */
export const share = (value: unknown, path: string): Fault | undefined =>
  isNumber(value) && value >= 0 && value <= 1 ? undefined : not(path, 'a number from 0 to 1');
/* a place on the earth: longitude, then latitude */
export const place = (value: unknown, path: string): Fault | undefined =>
  Array.isArray(value) && value.length === 2 && value.every(isNumber)
    ? undefined
    : not(path, 'a place, a longitude and a latitude');
/* one of the words a member can be */
export const oneOf =
  (...words: string[]) =>
  (value: unknown, path: string): Fault | undefined =>
    typeof value === 'string' && words.includes(value)
      ? undefined
      : not(path, words.map(word => `"${word}"`).join(' or '));
/* a list, each entry of which is checked */
export const list =
  (each: (value: unknown, path: string) => Fault | undefined) =>
  (value: unknown, path: string): Fault | undefined => {
    if (!Array.isArray(value)) {
      return not(path, 'a list');
    }
    for (let at = 0; at < value.length; at++) {
      const fault = each(value[at], `${path}[${at}]`);
      if (fault) {
        return fault;
      }
    }
    return undefined;
  };
/* an object, whose members are checked */
export const object =
  (members: (value: Record<string, unknown>, path: string) => Fault | undefined) =>
  (value: unknown, path: string): Fault | undefined =>
    isObject(value) ? members(value, path) : not(path, 'an object');
/* a document, which is an object: its members by their own names */
export const document =
  (members: (value: Record<string, unknown>) => Fault | undefined) =>
  (value: unknown): Fault | undefined =>
    isObject(value) ? members(value) : 'the document is not an object';
