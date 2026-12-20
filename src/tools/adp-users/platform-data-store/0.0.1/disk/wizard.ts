/* What a data store brings to the New Project wizard: the stores a solution keeps what it knows in, and a database,
   a cache or a place for files of each, in the Data area. */
import type { WizardPart } from '../../../../../core/platform/kind';

const DATA = [
  ['postgres', 'PostgreSQL', 'A relational database'],
  ['sqlserver', 'SQL Server', 'A relational database'],
  ['mongodb', 'MongoDB', 'A document database'],
  ['redis', 'Redis', 'A cache and a key-value store'],
  ['blob', 'Object storage', 'Files and large objects'],
] as const;

export const wizard = {
  options: DATA.map(([id, label, about], at) => ({ question: 'data', id, label, about, at })),
  recipes: ({ backed, item, group }) => [
    ...DATA.slice(0, 3).map(([id, label], at) => ({
      id: 'data-' + id,
      name: `${label} database`,
      area: 'Data',
      sizes: backed,
      needs: [id],
      about: 'A database, and the schemas of what it holds.',
      elements: [
        item(`${label} database`, 'datastore'),
        group(id === 'mongodb' ? 'Collections' : 'Tables', ['schema']),
      ],
      at: 28 + at,
    })),
    {
      id: 'data-redis',
      name: 'Redis cache',
      area: 'Data',
      sizes: backed,
      needs: ['redis'],
      about: 'A cache in front of what is slow to ask for.',
      elements: [item('Redis cache', 'datastore')],
      at: 31,
    },
    {
      id: 'data-blob',
      name: 'Object storage',
      area: 'Data',
      sizes: backed,
      needs: ['blob'],
      about: 'A place for files and large objects.',
      elements: [item('Object storage', 'datastore')],
      at: 32,
    },
  ],
} satisfies WizardPart;
