/* The examples as examples/examples.yaml names them, in its order, each with the name its project has
   (examples/<folder>/.adp): what the New Project wizard offers, for the tests that hold the wizard and the online
   version to it. An example is named in examples/examples.yaml once, and no test names them all again. */
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';

const said = parse(readFileSync('examples/examples.yaml', 'utf8'));

/** @type {Array<{ id: string, folder: string, name: string, branch: string }>} */
export const EXAMPLES = said.examples.map(({ id, folder, branch }) => ({
  id,
  folder,
  branch,
  name: String(parse(readFileSync(`examples/${folder}/.adp`, 'utf8')).name),
}));
