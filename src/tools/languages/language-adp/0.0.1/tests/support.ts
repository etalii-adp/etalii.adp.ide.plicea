/* What the tests of the ADP settings language share: the schemas of the settings of every tool Plicea comes with, the
   .adp files of the examples, and what the language says of a text, asked as its sessions ask it, with the work of
   the data languages done in the thread of the test. */
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { allTools } from '../../../../../core/loader/set';
import type { LanguageOffer, LanguagePosition } from '../../../../ide/ide-language/0.0.1/public';
import type { DataFinding } from '../../../../libraries/library-language-data/0.0.1/public';
import { work } from '../../../../libraries/library-language-data/0.0.1/worker/worker';
import { said } from '../service/service';

let schemas: readonly object[] | undefined;
export const settingsSchemas = (): readonly object[] =>
  (schemas ??= allTools().flatMap(set => set.settingsSchemas ?? []));

/** What the language answers of a text, as a session asks its worker; undefined where the file gets no help. */
export async function ask<R>(
  what: 'check' | LanguageOffer,
  address: string,
  text: string,
  position?: LanguagePosition,
): Promise<R | undefined> {
  const request = await said.builtIn?.asked(what, { address, text, uri: `file:///${address}` }, position, {
    setting: () => Promise.resolve(undefined),
    settingsSchemas,
  });
  return request === undefined ? undefined : ((await work.run(request)) as R);
}
export const findingsOf = (address: string, text: string): Promise<DataFinding[] | undefined> =>
  ask<DataFinding[]>('check', address, text);

/** Every .adp under examples/, by its address from the root of the repository, with its text. */
export async function exampleFiles(): Promise<Array<{ address: string; text: string }>> {
  const names = await readdir(join(process.cwd(), 'examples'), { recursive: true });
  const found = names
    .map(name => name.replaceAll('\\', '/'))
    .filter(name => name.endsWith('.adp') && !name.includes('node_modules/'))
    .sort();
  return Promise.all(
    found.map(async name => ({
      address: `examples/${name}`,
      text: await readFile(join(process.cwd(), 'examples', name), 'utf8'),
    })),
  );
}
