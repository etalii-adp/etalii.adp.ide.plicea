/* What a data store brings to the New Project wizard: the stores a solution keeps what it knows in, and a database,
   a cache or a place for files of each, in the Data area. */
import { texts } from 'folder-texts:./templates';
import type { WizardPart } from '../../../../../core/platform/kind/wizard';

const DATA = [
  ['postgres', 'PostgreSQL', 'A relational database'],
  ['sqlserver', 'SQL Server', 'A relational database'],
  ['mongodb', 'MongoDB', 'A document database'],
  ['redis', 'Redis', 'A cache and a key-value store'],
  ['blob', 'Object storage', 'Files and large objects'],
] as const;

/* what each store is set to on this computer, as its compose.yaml has it (templates) */
const LOCAL = {
  postgres: [
    'PostgreSQL 18',
    'localhost:5432',
    'Host=localhost;Port=5432;Database=tasks;Username=tasks;Password=tasks',
  ],
  sqlserver: [
    'SQL Server 2022',
    'localhost:1433',
    'Server=localhost,1433;Database=tasks;User Id=sa;Password=Local-only-1;TrustServerCertificate=true', // NOSONAR -- the password of a database on a person's own computer, as its compose.yaml has it
  ],
  mongodb: ['MongoDB 8', 'localhost:27017', 'mongodb://localhost:27017/tasks'],
  redis: ['Redis 8', 'localhost:6379', 'localhost:6379'],
  blob: ['Azure Blob Storage', 'localhost:10000', 'UseDevelopmentStorage=true'],
} as const satisfies Record<string, readonly [engine: string, address: string, connection: string]>;
const settings = (id: keyof typeof LOCAL, holds: string): object => ({
  sections: [
    [
      'Store',
      [
        ['Engine', 'text', LOCAL[id][0]],
        ['Holds', 'text', holds],
      ],
    ],
    [
      'On this computer',
      [
        ['Address', 'mono', LOCAL[id][1]],
        ['Connection', 'mono', LOCAL[id][2]],
      ],
    ],
  ],
});
/* the table or the collection the Tasks service keeps its tasks in */
const TASKS = {
  fields: [
    ['id', 'string', true, 'unique', ''],
    ['title', 'string', true, '', ''],
    ['due', 'date', false, '', ''],
    ['done', 'boolean', true, '', ''],
  ],
  settings: { format: 'JSON', version: '1', compat: 'Backward' },
};

export const wizard = {
  options: DATA.map(([id, label, about], at) => ({ question: 'data', id, label, about, at })),
  recipes: ({ backed, begun, group, template }) => [
    ...DATA.slice(0, 3).map(([id, label], at) => ({
      id: 'data-' + id,
      name: `${label} database`,
      area: 'Data',
      sizes: backed,
      needs: [id],
      about: 'A database that runs on your own computer, and the schemas of what it holds.',
      elements: [
        begun(`${label} database`, 'platform-data-store', settings(id, 'The tasks')),
        group(id === 'mongodb' ? 'Collections' : 'Tables', ['data-schema'], [begun('Tasks', 'data-schema', TASKS)]),
        template(texts, { from: id, name: `Run ${label}`, folder: id }),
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
      elements: [
        begun('Redis cache', 'platform-data-store', settings('redis', 'Answers that are slow to make')),
        template(texts, { from: 'redis', name: 'Run Redis', folder: 'redis' }),
      ],
      at: 31,
    },
    {
      id: 'data-blob',
      name: 'Object storage',
      area: 'Data',
      sizes: backed,
      needs: ['blob'],
      about: 'A place for files and large objects.',
      elements: [
        begun('Object storage', 'platform-data-store', settings('blob', 'Files that belong to a task')),
        template(texts, { from: 'blob', name: 'Run object storage', folder: 'storage' }),
      ],
      at: 32,
    },
  ],
} satisfies WizardPart;
