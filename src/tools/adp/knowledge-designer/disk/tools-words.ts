/* The words of a knowledge table: the types of a property, the colours of an option, the operators of a condition, the
   calculations of a column and the keys a cell holds its value under, as the file of a table (tools-disk.ts) and a
   collaboration on one (service/collaborate/) both read them. */
import type { TableCalculation, TableCellKey, TableOperator, TablePropertyType } from '../tools-document';

export const TYPES: readonly TablePropertyType[] = [
  'text',
  'number',
  'checkbox',
  'date',
  'dateTime',
  'time',
  'selection',
  'multipleSelection',
  'relation',
  'link',
];
/* the definition's ten, and teal, which the concept draws; gray, brown and pink are kept and drawn as default */
export const COLOURS: readonly string[] = [
  'default',
  'gray',
  'brown',
  'orange',
  'yellow',
  'green',
  'blue',
  'purple',
  'pink',
  'red',
  'teal',
];
export const OPERATORS: readonly TableOperator[] = [
  'is',
  'is-not',
  'contains',
  'does-not-contain',
  'starts-with',
  'ends-with',
  'equals',
  'does-not-equal',
  'greater-than',
  'less-than',
  'at-least',
  'at-most',
  'is-checked',
  'is-not-checked',
  'is-before',
  'is-after',
  'is-on-or-before',
  'is-on-or-after',
  'is-empty',
  'is-not-empty',
];
export const CALCULATIONS: readonly TableCalculation[] = [
  'count-all',
  'count-values',
  'count-unique',
  'count-empty',
  'count-not-empty',
  'percent-empty',
  'percent-not-empty',
  'earliest',
  'latest',
  'date-range',
  'sum',
  'average',
  'median',
  'min',
  'max',
  'range',
];
/* the keys a cell holds its value under, in the order they are written */
export const VALUES: readonly TableCellKey[] = [
  'text',
  'number',
  'checked',
  'date',
  'dateTime',
  'time',
  'option',
  'options',
  'rows',
  'item',
];
