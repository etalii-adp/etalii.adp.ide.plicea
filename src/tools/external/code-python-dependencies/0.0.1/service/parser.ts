/* The Python that reads Python: it makes the form a program is followed in (library-dependencies, program.ts) of the
   source it is handed on its standard input, with the ast module every Python has, and writes it as JSON. It imports and
   runs nothing of the source. */
import { EXPRESSIONS } from './program/expressions';
import { STATEMENTS } from './program/statements';

export const PARSER = EXPRESSIONS + STATEMENTS;
