/* Reads a Rust file into what the diagram of its dependencies needs. */
import type { RustFile } from './parser';
import { Parser } from './parser-class';

/** What a Rust file says. */
export function readRust(text: string): RustFile {
  const parser = new Parser(text);
  const module = parser.file();
  return { module, notes: parser.notes };
}
