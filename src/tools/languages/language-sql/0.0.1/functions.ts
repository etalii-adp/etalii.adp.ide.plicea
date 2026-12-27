/* The functions of SQL the language offers and describes: those the dialects share, so that none is offered that the
   database of a query does not have. */
export interface SqlFunction {
  readonly name: string;
  readonly takes: string;
  readonly about: string;
}

export const FUNCTIONS: readonly SqlFunction[] = [
  { name: 'abs', takes: 'number', about: 'The number without its sign.' },
  { name: 'avg', takes: 'expression', about: 'The average of the values of the rows of a group.' },
  { name: 'ceil', takes: 'number', about: 'The smallest whole number that is not less than the number.' },
  { name: 'coalesce', takes: 'value, …', about: 'The first of the values that is not null.' },
  { name: 'concat', takes: 'text, …', about: 'The texts one after another.' },
  { name: 'count', takes: 'expression', about: 'How many rows of a group have a value; count(*) counts every row.' },
  { name: 'dense_rank', takes: '', about: 'The rank of a row in its window, with no gaps after rows that are equal.' },
  { name: 'exp', takes: 'number', about: 'e to the power of the number.' },
  { name: 'first_value', takes: 'expression', about: 'The value in the first row of the window.' },
  { name: 'floor', takes: 'number', about: 'The largest whole number that is not more than the number.' },
  { name: 'greatest', takes: 'value, …', about: 'The largest of the values.' },
  { name: 'lag', takes: 'expression, rows', about: 'The value so many rows before this one in its window.' },
  { name: 'last_value', takes: 'expression', about: 'The value in the last row of the window.' },
  { name: 'lead', takes: 'expression, rows', about: 'The value so many rows after this one in its window.' },
  { name: 'least', takes: 'value, …', about: 'The smallest of the values.' },
  { name: 'length', takes: 'text', about: 'How long the text is.' },
  { name: 'ln', takes: 'number', about: 'The natural logarithm of the number.' },
  { name: 'lower', takes: 'text', about: 'The text in small letters.' },
  { name: 'max', takes: 'expression', about: 'The largest value of the rows of a group.' },
  { name: 'min', takes: 'expression', about: 'The smallest value of the rows of a group.' },
  { name: 'nullif', takes: 'value, other', about: 'Null where the two are equal, and else the first.' },
  { name: 'power', takes: 'number, exponent', about: 'The number to the power of the exponent.' },
  { name: 'rank', takes: '', about: 'The rank of a row in its window, with gaps after rows that are equal.' },
  {
    name: 'replace',
    takes: 'text, from, to',
    about: 'The text with every occurrence of one text replaced by another.',
  },
  { name: 'round', takes: 'number, digits', about: 'The number rounded to so many digits after the point.' },
  { name: 'row_number', takes: '', about: 'The number of a row in its window, from 1.' },
  { name: 'sqrt', takes: 'number', about: 'The square root of the number.' },
  { name: 'substring', takes: 'text, from, length', about: 'The part of the text from a place, counted from 1.' },
  { name: 'sum', takes: 'expression', about: 'The sum of the values of the rows of a group.' },
  { name: 'trim', takes: 'text', about: 'The text without the spaces before and after it.' },
  { name: 'upper', takes: 'text', about: 'The text in capitals.' },
];
