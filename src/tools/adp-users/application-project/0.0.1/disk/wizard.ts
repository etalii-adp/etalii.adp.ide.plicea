/* What a project of source files brings to the New Project wizard: the console application of each language whose console
   application is one, in the Applications area. */

import type { WizardPart } from '../../../../../core/platform/kind/wizard';
export const wizard = {
  recipes: ({ languages, template }) =>
    languages
      .filter(language => language.console === 'application-project')
      .map(language => ({
        id: 'console-' + language.id,
        name: `${language.short} console application`,
        area: 'Applications',
        sizes: ['console'],
        needs: [language.id],
        about:
          'A tool that keeps a list of tasks from the command line: its commands, what they work on, and their tests.',
        elements: [template(language.texts, language.templates.console)],
        at: languages.indexOf(language) * 3,
      })),
} satisfies WizardPart;
