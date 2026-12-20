/* What a data pipeline brings to the New Project wizard: the data lakehouse, its sources, pipelines and tables, in the
   Data area. */
import type { WizardPart } from '../../../../../core/platform/kind';

export const wizard = {
  options: [
    {
      question: 'data',
      id: 'lakehouse',
      label: 'Data lakehouse',
      about: 'Sources, pipelines and tables for analysis',
      at: 5,
    },
  ],
  recipes: ({ backed, item, group }) => [
    {
      id: 'data-lakehouse',
      name: 'Data lakehouse',
      area: 'Data',
      sizes: backed,
      needs: ['lakehouse'],
      about: 'Data that comes in from sources, through pipelines, into tables for analysis.',
      elements: [
        group('Sources', ['source']),
        group('Pipelines', ['pipeline'], [item('First ingestion', 'pipeline')]),
        group('Tables', ['schema']),
      ],
      at: 33,
    },
  ],
} satisfies WizardPart;
