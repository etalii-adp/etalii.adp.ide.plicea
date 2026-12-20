/* What a service brings to the New Project wizard: a service with an API and a worker in each language, and the API
   gateway of a large solution, in the Services area. */
import type { WizardPart } from '../../../../../core/platform/kind';

export const wizard = {
  recipes: ({ languages, large, backed, item, group, level, code, source, sources }) => [
    ...languages.flatMap(language => [
      {
        id: 'service-' + language.id,
        name: `${language.short} service with an API`,
        area: 'Services',
        sizes: backed,
        needs: [language.id],
        about: 'A service: where it starts, its endpoints, what it knows of its domain, and the contracts of its API.',
        elements: [
          level(
            `${language.short} service`,
            'service',
            ['group', language.project, 'schema'],
            [
              code(language, 'Host', language.project, [
                source(language, 'Main', language.main),
                sources(language, 'Endpoints', ['Health endpoint']),
                sources(language, 'Domain'),
                sources(language, 'Tests', ['Endpoint tests']),
              ]),
              group('Contracts', ['schema'], [item('Request', 'schema'), item('Response', 'schema')]),
            ],
          ),
        ],
        at: languages.indexOf(language) * 3 + 1,
      },
      {
        id: 'worker-' + language.id,
        name: `${language.short} worker`,
        area: 'Services',
        sizes: large,
        needs: [language.id],
        about: 'A service without an API of its own: it takes messages and jobs and handles them.',
        elements: [
          level(
            `${language.short} worker`,
            'service',
            ['group', language.project, 'schema'],
            [
              code(language, 'Host', language.project, [
                source(language, 'Main', language.main),
                sources(language, 'Handlers', ['Message handler']),
              ]),
            ],
          ),
        ],
        at: languages.indexOf(language) * 3 + 2,
      },
    ]),
    {
      id: 'gateway',
      name: 'API gateway',
      area: 'Services',
      sizes: large,
      needs: [],
      about: 'The one way in from outside, with the routes to the services behind it.',
      elements: [
        level(
          'API gateway',
          'service',
          ['group', 'schema'],
          [group('Routes', ['schema'], [item('Public API', 'schema')])],
        ),
      ],
      at: 52,
    },
  ],
} satisfies WizardPart;
