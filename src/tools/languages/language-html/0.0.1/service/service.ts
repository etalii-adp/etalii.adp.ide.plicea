/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by
   tools.mjs. The language of HTML files: the calls are those ide-language makes for every language, and its language
   service is the tool's own worker, asked with the text of a file. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import { languageCalls, languageDisposed, type LanguageSaid } from '../../../../ide/ide-language/0.0.1/public';
import { WORKER, type HtmlAsked } from '../asked';
import { named } from '../tool';

export const said: LanguageSaid = {
  name: 'HTML',
  endings: named.serves,
  id: () => 'html',
  builtIn: {
    tool: WORKER,
    offers: ['describe', 'complete'],
    asked: (what, file, position): HtmlAsked | undefined => {
      if (what === 'check') {
        return { do: 'check', text: file.text };
      }
      return (what === 'describe' || what === 'complete') && position
        ? { do: what, text: file.text, position }
        : undefined;
    },
  },
};

export const tool = {
  calls: languageCalls(said),
  dispose: () => {
    languageDisposed(said);
  },
} satisfies ToolService;
