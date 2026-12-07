/* What one folder of the examples is as a module of its own (gen/examples/, written by example.mjs): the text of each of
   its files, by its path from the folder of the examples, its pictures, and its web pages as the documents their tool is handed, by
   the id of the page. A page loads such a module only where its storage starts from the example data, and the program
   of a real workspace only where a copy of an example is made. */
import type { PageDocument } from '../../../storage/documents';

export interface ExampleFiles {
  files: Record<string, string>;
  /* the files that are pictures (spec 107), in base64, by their path from the folder of the examples */
  pictures?: Record<string, string>;
  pages: Record<string, PageDocument>;
}
