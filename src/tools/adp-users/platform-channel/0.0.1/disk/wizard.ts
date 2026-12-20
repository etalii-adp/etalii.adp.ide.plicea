/* What a channel brings to the New Project wizard: the ways the parts of a solution tell each other what happened,
   and the channels and messages of each, in the Messaging area. */
import type { WizardPart } from '../../../../../core/platform/kind';

const MESSAGING = [
  ['kafka', 'Apache Kafka', 'Streams of events'],
  ['rabbitmq', 'RabbitMQ', 'Queues and routing'],
  ['bus', 'Cloud message bus', 'Queues and topics as a managed service'],
] as const;

export const wizard = {
  options: MESSAGING.map(([id, label, about], at) => ({ question: 'messaging', id, label, about, at })),
  recipes: ({ item, group }) =>
    MESSAGING.map(([id, label], at) => ({
      id: 'messaging-' + id,
      name: `${label} messaging`,
      area: 'Messaging',
      sizes: ['service', 'distributed', 'platform'],
      needs: [id],
      about: 'The channels the parts of the solution talk through, and the schemas of their messages.',
      elements: [
        group('Channels', ['channel'], [item(`${label} events`, 'channel')]),
        group('Messages', ['schema'], [item('Event envelope', 'schema')]),
      ],
      at: 36 + at,
    })),
} satisfies WizardPart;
