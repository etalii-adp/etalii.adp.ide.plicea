/* A call of the test note's page (src/core/platform/service/tool-service.ts): says back what it is given, keeps it, and tells
   the pages that it did, so that a test sees every face a call is handed. */
import { present } from '../../../../../../../src/core/platform/present';
import type { ToolCalls } from '../../../../../../../src/core/platform/service/tool-call';

export const calls: ToolCalls = {
  echo: {
    title: 'Say back',
    arguments: {
      type: 'object',
      properties: { text: { type: 'string', description: 'What to say back', maxLength: 100 } },
      required: ['text'],
    },
    async run(args: { text: string }, host) {
      await host.keep('said/last.txt', args.text);
      host.push('said', { text: args.text });
      return {
        text: args.text,
        kept: await host.kept('said/last.txt'),
        secret: (await host.secret('key')) !== undefined,
        setting: (await host.setting('colour')) ?? null,
        online: host.offered.online,
      };
    },
  },
  work: {
    title: 'Work beside the service',
    arguments: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'What to work on', maxLength: 100 },
        waitMs: { type: 'integer', description: 'How long the work takes', minimum: 0, maximum: 60_000 },
        fails: { type: 'boolean', description: 'Whether it goes wrong' },
        timeoutMs: { type: 'integer', description: 'How long it may take', minimum: 1, maximum: 60_000 },
      },
      required: ['text'],
    },
    run: ({ timeoutMs, ...request }: { text: string; timeoutMs?: number }, host) =>
      present(host.worker, 'host.worker').ask('test-note', request, timeoutMs === undefined ? {} : { timeoutMs }),
  },
};
