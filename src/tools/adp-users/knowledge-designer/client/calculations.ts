/* What the calculations of a column are called, as the line under a column and a rollup offer them. */
import type { TableCalculation } from '../document';

/* what a calculation is called in the menu that chooses one, and before its value in the line */
export const CALCULATIONS: Record<TableCalculation, readonly [string, string]> = {
  'count-all': ['Count all', 'Count'],
  'count-values': ['Count values', 'Values'],
  'count-unique': ['Count unique values', 'Unique'],
  'count-empty': ['Count empty', 'Empty'],
  'count-not-empty': ['Count not empty', 'Not empty'],
  'percent-empty': ['Percent empty', 'Empty'],
  'percent-not-empty': ['Percent not empty', 'Not empty'],
  earliest: ['Earliest date', 'Earliest'],
  latest: ['Latest date', 'Latest'],
  'date-range': ['Date range', 'Range'],
  sum: ['Sum', 'Sum'],
  average: ['Average', 'Average'],
  median: ['Median', 'Median'],
  min: ['Min', 'Min'],
  max: ['Max', 'Max'],
  range: ['Range', 'Range'],
};
/* what a calculation is called in a menu */
export const calculationName = (calculation: TableCalculation): string => CALCULATIONS[calculation][0];
