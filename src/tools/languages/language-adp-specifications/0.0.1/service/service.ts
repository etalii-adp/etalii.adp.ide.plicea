/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by
   tools.mjs. The languages of ADP's specifications and definitions: the calls are those ide-language makes for every
   language, and its language service is the data languages' worker, asked to hold the JSON of a file to the schema of
   its language. The schemas are this tool's worker's to hand over, once, when the first such file is asked about. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import { languageCalls, languageDisposed, type LanguageSaid } from '../../../../ide/ide-language/0.0.1/public';
import { DATA_LANGUAGES, type DataAsked } from '../../../../libraries/library-language-data/0.0.1/public';
import { heldTo, saysItsLanguage, schemaNamed } from '../held';
import { named } from '../tool';

const OWN = 'language-adp-specifications';
let schemas: Promise<readonly object[]> | undefined;

export const said: LanguageSaid = {
  name: 'ADP languages',
  endings: named.serves,
  id: () => 'json',
  builtIn: {
    tool: DATA_LANGUAGES,
    offers: ['describe', 'complete'],
    asked: async (what, file, position, host): Promise<DataAsked | undefined> => {
      const { worker } = host;
      /* what another tool keeps under a name of its own, as plan.procedure.ded, is that tool's to read */
      if (!worker || (host.ownName?.(file.address) && !saysItsLanguage(file.text))) {
        return undefined;
      }
      schemas ??= worker.ask<readonly object[]>(OWN, { do: 'schemas' });
      const held = heldTo(
        file.address,
        await schemas.catch((error: unknown) => {
          /* asked again the next time */
          schemas = undefined;
          throw error;
        }),
      );
      if (!held) {
        return undefined;
      }
      const names = schemaNamed(file.text);
      const of = { as: 'json', text: file.text, schemas: held, ...(names ? { names } : {}) } as const;
      if (what === 'check') {
        return { do: 'check', ...of };
      }
      if (!position || (what !== 'describe' && what !== 'complete')) {
        return undefined;
      }
      return { do: what, position, ...of };
    },
  },
};

export const tool = {
  calls: languageCalls(said),
  dispose: () => {
    schemas = undefined;
    languageDisposed(said);
  },
} satisfies ToolService;
