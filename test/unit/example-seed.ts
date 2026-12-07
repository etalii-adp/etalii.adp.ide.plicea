/* The example data as the seed of a storage in the page, with its examples loaded, for the tests that start from it. */
import { exampleSeed } from '../../src/service/backends/_example';
import { examplesIn } from '../../src/service/backends/_example/load';
import { FOLDERS } from '../../src/service/backends/_example/gen/examples';

export const example = await exampleSeed();

/* every folder of the examples as one: the text of each file by its path from the folder of the examples, and the web
   pages among them as the documents their tool is handed */
export const exampleFiles = await examplesIn(Object.keys(FOLDERS));
