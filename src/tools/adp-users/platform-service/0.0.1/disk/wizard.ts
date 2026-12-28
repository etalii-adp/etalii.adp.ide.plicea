/* What a platform service brings to the New Project wizard: where a solution runs, and the services of each way of
   hosting it, the managed services of its stores and messaging and an identity provider, in the Platform area. */
import { present } from '../../../../../core/platform/present';
import { texts } from 'folder-texts:./templates';
import type { WizardPart } from '../../../../../core/platform/kind/wizard';

const HOSTING = [
  ['paas', 'Platform as a service', 'Managed hosting, databases and secrets'],
  ['kubernetes', 'Kubernetes', 'Containers on a cluster'],
  ['serverless', 'Serverless functions', 'Functions that run on demand'],
  ['servers', 'Own servers', 'Servers you run yourself'],
] as const;
const MANAGED = [
  ['postgres', 'Managed PostgreSQL'],
  ['sqlserver', 'Managed SQL Server'],
  ['mongodb', 'Managed MongoDB'],
  ['redis', 'Managed Redis'],
  ['blob', 'Storage account'],
  ['kafka', 'Managed Kafka'],
  ['rabbitmq', 'Managed RabbitMQ'],
  ['bus', 'Message bus namespace'],
] as const;

/* what each service is for, and where it is first decided how large it is */
const FOR: Readonly<Record<string, readonly [purpose: string, size: string]>> = {
  'Application hosting': ['Runs the service from its container image', 'Two small instances'],
  'Secrets vault': ['Keeps DATABASE_URL and MESSAGING_URL, so that no file does', 'Standard'],
  Monitoring: ['Gathers logs, and warns when /health does not answer', 'Thirty days of logs'],
  'Managed PostgreSQL': ['Keeps the tasks', 'Two cores, 32 GB'],
  'Managed SQL Server': ['Keeps the tasks', 'Two cores, 32 GB'],
  'Managed MongoDB': ['Keeps the tasks', 'Two cores, 32 GB'],
  'Managed Redis': ['Keeps answers that are slow to make', '1 GB'],
  'Storage account': ['Keeps files that belong to a task', 'Standard, in two places'],
  'Managed Kafka': ['Carries what happened to a task, on the topic tasks', 'Basic, three partitions'],
  'Managed RabbitMQ': ['Carries what happened to a task, on the exchange tasks', 'Three small nodes'],
  'Message bus namespace': ['Carries what happened to a task, on the topic tasks', 'Standard'],
  'Container cluster': ['Runs the images of the services', 'Three small nodes'],
  'Container registry': ['Keeps the images the build makes', 'Basic'],
  Ingress: ['Sends /api on to the service', 'One address'],
  'Function app': ['Runs a function for each endpoint, only when it is asked', 'Paid by use'],
  'API management': ['The front door of the functions: keys, limits and versions', 'Paid by use'],
  'Application server': ['Runs the service from its container image', 'Two cores, 4 GB'],
  'Reverse proxy': ['Takes in what comes from outside, and keeps the certificates', 'One core, 1 GB'],
  'Identity provider': ['Says who signs in. The service asks nobody to sign in yet', 'By the number of people'],
};
const settings = (name: string): object => {
  const [purpose, size] = present(FOR[name], name);
  return {
    sections: [
      [
        'Service',
        [
          ['For', 'text', purpose],
          ['Size to start with', 'text', size],
        ],
      ],
    ],
  };
};

export const wizard = {
  options: HOSTING.map(([id, label, about], at) => ({ question: 'hosting', id, label, about, at })),
  recipes: ({ backed, askedOf, begun, template }) => {
    const service = (...names: string[]) => names.map(name => begun(name, 'platform-service', settings(name)));
    return [
      {
        id: 'host-paas',
        name: 'Platform as a service',
        area: 'Platform',
        sizes: backed,
        needs: ['paas'],
        about: 'The managed services the solution runs on.',
        elements: service('Application hosting', 'Secrets vault', 'Monitoring'),
        at: 39,
      },
      ...MANAGED.map(([id, name], at) => ({
        id: 'host-paas-' + id,
        name,
        area: 'Platform',
        sizes: askedOf(id, backed),
        needs: ['paas', id],
        about: 'The platform runs it for you: sizing, backups and updates are settings.',
        elements: service(name),
        at: 40 + at,
      })),
      {
        id: 'host-kubernetes',
        name: 'Kubernetes cluster',
        area: 'Platform',
        sizes: backed,
        needs: ['kubernetes'],
        about: 'A cluster, the registry its images come from, the way in, and the manifests of the service.',
        elements: [
          ...service('Container cluster', 'Container registry', 'Ingress'),
          template(texts, { from: 'kubernetes', name: 'Manifests', folder: 'manifests' }),
        ],
        at: 48,
      },
      {
        id: 'host-serverless',
        name: 'Serverless functions',
        area: 'Platform',
        sizes: backed,
        needs: ['serverless'],
        about: 'Functions that run on demand, behind one front door.',
        elements: service('Function app', 'API management'),
        at: 49,
      },
      {
        id: 'host-servers',
        name: 'Own servers',
        area: 'Platform',
        sizes: backed,
        needs: ['servers'],
        about: 'The servers the solution runs on, and what is in front of them.',
        elements: service('Application server', 'Reverse proxy'),
        at: 50,
      },
      {
        id: 'host-identity',
        name: 'Identity provider',
        area: 'Platform',
        sizes: ['web', 'mobile', 'distributed', 'platform'],
        needs: [],
        about: 'Who signs in, and what they may do.',
        elements: service('Identity provider'),
        at: 51,
      },
    ];
  },
} satisfies WizardPart;
