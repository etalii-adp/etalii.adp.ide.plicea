/* What a data pipeline brings to the New Project wizard: the data lakehouse, its sources, pipelines and tables, in the
   Data area. */

import type { WizardPart } from '../../../../../core/platform/kind/wizard';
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
  recipes: ({ backed, begun, group }) => [
    {
      id: 'data-lakehouse',
      name: 'Data lakehouse',
      area: 'Data',
      sizes: backed,
      needs: ['lakehouse'],
      about: 'Data that comes in from sources, through pipelines, into tables for analysis.',
      elements: [
        group('Sources', ['data-source']),
        group(
          'Pipelines',
          ['data-pipeline'],
          [
            begun('First ingestion', 'data-pipeline', {
              nodes: [
                { n: 'Read the tasks', t: 'Source', x: 0, y: 0 },
                { n: 'Check their fields', t: 'Validate', x: 1, y: 0 },
                { n: 'Work out which were late', t: 'Transform', x: 2, y: 0 },
                { n: 'Write the table', t: 'Sink', x: 3, y: 0 },
              ],
              edges: [
                [0, 1],
                [1, 2],
                [2, 3],
              ],
            }),
          ],
        ),
        group('Tables', ['data-schema']),
      ],
      at: 33,
    },
  ],
} satisfies WizardPart;
