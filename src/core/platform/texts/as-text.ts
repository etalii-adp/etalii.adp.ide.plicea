import { perhaps } from '../present';

/* A value of which only the program that sent it knows the type, as the text it says: a text as it is, a number or a
   switch as it is written, and anything else as JSON, where String() would say "[object Object]" of it
   (ADP-SECURITY-006 of etalii.adp's TypeScript guiding principles). A value that is not there says `none`. */
export function asText(value: unknown, none = ''): string {
  switch (typeof value) {
    case 'string':
      return value;
    case 'undefined':
      return none;
    case 'number':
    case 'bigint':
    case 'boolean':
    case 'symbol':
      return String(value);
    default:
      return value === null ? none : (perhaps(JSON.stringify(value)) ?? none);
  }
}
