/* What a platform service brings to the New Project wizard: where a solution runs, and the services of each way of
   hosting it, the managed services of its stores and messaging and an identity provider, in the Platform area. */
import type { WizardPart } from '../../../../../core/platform/kind';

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

export const wizard = {
  options: HOSTING.map(([id, label, about], at) => ({ question: 'hosting', id, label, about, at })),
  recipes: ({ backed, askedOf, item }) => {
    const service = (...names: string[]) => names.map(name => item(name, 'platformservice'));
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
        about: 'A cluster, the registry its images come from, and the way in.',
        elements: service('Container cluster', 'Container registry', 'Ingress'),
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
