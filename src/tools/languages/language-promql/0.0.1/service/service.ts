/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by
   tools.mjs. The language of PromQL files: the calls are those ide-language makes for every language, and its language
   service is the tool's own worker. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import { languageCalls, languageDisposed } from '../../../../ide/ide-language/0.0.1/public';
import { queryLanguage } from '../../../../libraries/library-language-query/0.0.1/public';
import { named } from '../tool';

export const said = queryLanguage({
  tool: 'language-promql',
  name: 'PromQL',
  id: 'promql',
  endings: named.serves,
  offers: ['describe', 'complete'],
});

export const tool = {
  calls: languageCalls(said),
  dispose: () => {
    languageDisposed(said);
  },
} satisfies ToolService;
