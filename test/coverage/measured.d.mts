/* What measured.mjs offers, for the unit test of it. */
/** the lines of a source that run something, in its order; text is what the source holds, where it is read already */
export function linesOf(file: string, text?: string): number[];
/** adds to ran, by source and line, the most a line ran as a file of V8 says it */
export function addRan(ran: Map<string, Map<number, number>>, said: unknown): void;
