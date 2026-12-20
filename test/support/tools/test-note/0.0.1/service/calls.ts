/* A call of the test note's page (src/core/platform/service/tool-service.ts): says back what it is given, keeps it, and tells
   the pages that it did, so that a test sees every face a call is handed. */
import type { ToolCalls } from '../../../../../../src/core/platform/service/tool-service';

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
};
