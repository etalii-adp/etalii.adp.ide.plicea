/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by
   tools.mjs. The language of .adp files: the calls are those ide-language makes for every language, and its language
   service is the data languages' worker, asked to hold the YAML of a file to the schema of the kind it names. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import { languageCalls, languageDisposed, type LanguageSaid } from '../../../../ide/ide-language/0.0.1/public';
import { DATA_LANGUAGES, type DataAsked } from '../../../../libraries/library-language-data/0.0.1/public';
import { schemasOf } from '../schemas';
import { named } from '../tool';

export const said: LanguageSaid = {
  name: 'ADP settings',
  endings: named.serves,
  id: () => 'yaml',
  builtIn: {
    tool: DATA_LANGUAGES,
    offers: ['describe', 'complete'],
    asked: (what, file, position, host): DataAsked | undefined => {
      const schemas = schemasOf(file.address, file.text, host.settingsSchemas?.() ?? []);
      if (!schemas) {
        return undefined;
      }
      const of = { as: 'yaml', text: file.text, schemas } as const;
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
    languageDisposed(said);
  },
} satisfies ToolService;
