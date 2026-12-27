/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by
   tools.mjs. The language of YAML files: the calls are those ide-language makes for every language, and its language
   service is the data languages' worker, asked to hold the text of a file to the schema it names. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import { languageCalls, languageDisposed, type LanguageSaid } from '../../../../ide/ide-language/0.0.1/public';
import { DATA_LANGUAGES, dataAsked } from '../../../../libraries/library-language-data/0.0.1/public';
import { named, tool as declared } from '../tool';

export const said: LanguageSaid = {
  name: 'YAML',
  endings: named.serves,
  id: () => 'yaml',
  builtIn: {
    tool: DATA_LANGUAGES,
    offers: ['describe', 'complete'],
    asked: (what, file, position, host) =>
      dataAsked({ as: 'yaml', language: named.label, tool: declared }, what, file, position, host),
  },
};

export const tool = {
  calls: languageCalls(said),
  dispose: () => {
    languageDisposed(said);
  },
} satisfies ToolService;
