/* An object that stands in for a whole one in a test: only what the code under test reads of it is there. It is said
   here once, so that no test asserts an object of its own to be what it is not. */
/* oxlint-disable-next-line typescript/no-unnecessary-type-parameters -- the caller, or the place it is given to, says what it stands for */
export const standIn = <T>(of: object = {}): T => of as T;

/* What a class keeps to itself, for a test that looks at it: which member that is, the test says. */
/* oxlint-disable-next-line typescript/no-unnecessary-type-parameters -- the caller says what it looks at */
export const insideOf = <T>(of: object): T => of as T;
