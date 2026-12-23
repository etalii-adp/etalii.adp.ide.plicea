/* What a .NET project brings to the New Project wizard: the console application of each language whose console
   application is one, in the Applications area. */
import type { WizardPart } from '../../../../../core/platform/kind';

export const wizard = {
  recipes: ({ languages, level, source, sources }) =>
    languages
      .filter(language => language.console === 'netproj')
      .map(language => ({
        id: 'console-' + language.id,
        name: `${language.short} console application`,
        area: 'Applications',
        sizes: ['console'],
        needs: [language.id],
        about: 'One application that runs from the command line, with its commands apart from where it starts.',
        elements: [
          /* it takes what a .NET project takes, and groups */
          level(
            'Console application',
            language.console,
            [language.file, 'netstructure', 'group'],
            [
              source(language, 'Main', language.main),
              sources(language, 'Commands', ['Command', 'Help command']),
              sources(language, 'Tests', ['Command tests']),
            ],
          ),
        ],
        at: languages.indexOf(language) * 3,
      })),
} satisfies WizardPart;
