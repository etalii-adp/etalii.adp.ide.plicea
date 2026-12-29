/* What a channel brings to the New Project wizard: the ways the parts of a solution tell each other what happened,
   and the channels and messages of each, in the Messaging area. */
import { texts } from 'folder-texts:./templates';
import type { WizardPart } from '../../../../../core/platform/kind/wizard';

const MESSAGING = [
  ['kafka', 'Apache Kafka', 'Streams of events'],
  ['rabbitmq', 'RabbitMQ', 'Queues and routing'],
  ['bus', 'Cloud message bus', 'Queues and topics as a managed service'],
] as const;

/* the channel of each, as the services and workers of the templates use it */
const CHANNEL = {
  kafka: [
    ['Topic', 'mono', 'tasks'],
    ['Address on this computer', 'mono', 'kafka://localhost:9092'],
    ['Heard by', 'chips', ['reminders']],
  ],
  rabbitmq: [
    ['Exchange', 'mono', 'tasks'],
    ['Queues', 'chips', ['reminders']],
    ['Address on this computer', 'mono', 'amqp://tasks:tasks@localhost:5672'],
  ],
  bus: [
    ['Topic', 'mono', 'tasks'],
    ['Subscriptions', 'chips', ['reminders']],
  ],
} as const;
const channel = (id: keyof typeof CHANNEL): object => ({
  sections: [
    ['Channel', CHANNEL[id]],
    [
      'Messages',
      [
        ['Format', 'sel', 'JSON'],
        ['Types', 'chips', ['TaskAdded', 'TaskFinished']],
      ],
    ],
  ],
});
/* what happened to a task, as it is told */
const TASK_EVENT = {
  fields: [
    ['type', 'string', true, '', ''],
    ['task.id', 'string', true, '', ''],
    ['task.title', 'string', true, '', ''],
    ['task.due', 'date', false, '', ''],
    ['task.done', 'boolean', true, '', ''],
  ],
  settings: { format: 'JSON', version: '1', compat: 'Backward' },
};

export const wizard = {
  options: MESSAGING.map(([id, label, about], at) => ({ question: 'messaging', id, label, about, at })),
  recipes: ({ begun, group, template }) =>
    MESSAGING.map(([id, label], at) => ({
      id: 'messaging-' + id,
      name: `${label} messaging`,
      area: 'Messaging',
      sizes: ['service', 'distributed', 'platform'],
      needs: [id],
      about: 'The channels the parts of the solution talk through, and the schemas of their messages.',
      elements: [
        group('Channels', ['platform-channel'], [begun(`${label} events`, 'platform-channel', channel(id))]),
        group('Messages', ['data-schema'], [begun('Task event', 'data-schema', TASK_EVENT)]),
        /* a managed service has nothing to run on this computer */
        ...(id === 'bus' ? [] : [template(texts, { from: id, name: `Run ${label}`, folder: id })]),
      ],
      at: 36 + at,
    })),
} satisfies WizardPart;
