/* Reads a Turtle document, with what is wrong with it. */
import { Broken, type TurtleDocument, lineOf } from './turtle';
import { Reader } from './turtle-reader';

/** Reads a Turtle text. A text that breaks Turtle reads as its fault, with where it is. */
export function readTurtle(text: string): TurtleDocument {
  const reader = new Reader(text);
  try {
    reader.read();
    return reader.document();
  } catch (error) {
    if (!(error instanceof Broken)) {
      throw error;
    }
    const { line, column } = lineOf(text, error.at);
    return { prefixes: {}, triples: [], owners: [], statements: [], fault: { message: error.message, line, column } };
  }
}
