/* What a service brings to the New Project wizard: a service with an API and a worker in each language, and the API
   gateway of a large solution, in the Services area. */
import { texts } from 'folder-texts:./templates';
import { calls, NEW_TASK, TASK } from './contract';
import type { WizardPart } from '../../../../../core/platform/kind/wizard';

export const wizard = {
  recipes: ({ languages, large, backed, group, level, begun, template }) => [
    ...languages.flatMap(language => [
      {
        id: 'service-' + language.id,
        name: `${language.short} service with an API`,
        area: 'Services',
        sizes: backed,
        needs: [language.id],
        about:
          'A service that keeps tasks: its API, what it knows of its domain, their tests, and the contracts of its API.',
        elements: [
          level(
            `${language.short} service`,
            'application-service',
            ['structure-group', language.project, 'data-schema'],
            [
              template(language.texts, language.templates.service),
              begun('Try the API', 'network-client-rest', calls(`{{port-${language.id}}}`)),
              group(
                'Contracts',
                ['data-schema'],
                [begun('Task', 'data-schema', TASK), begun('New task', 'data-schema', NEW_TASK)],
              ),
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
        about:
          'A service without an API of its own: it hears what happened to a task, and reminds of the ones that are late.',
        elements: [
          level(
            `${language.short} worker`,
            'application-service',
            ['structure-group', language.project, 'data-schema'],
            [template(language.texts, language.templates.worker)],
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
          'application-service',
          ['structure-group', 'data-schema'],
          [template(texts, { from: 'gateway', name: 'Gateway', folder: 'gateway' })],
        ),
      ],
      at: 52,
    },
  ],
} satisfies WizardPart;
