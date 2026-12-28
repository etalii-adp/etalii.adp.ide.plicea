/* The code a new editor starts with, and any tool whose document is the text of its file as it is: Plicea's own code
   editor with the colours of a language, checks of its lines, and functions of the agent that read and write it. */
import type { Texts } from '../work';

const DOCUMENT = `/* What @NAME@ keeps of an item: the text of its file as it is. */
export type ToolDocument = string;

/** The text of a file as lines, without the ends of its lines. */
export const linesOf = (text: ToolDocument): string[] => text.split(/\\r?\\n/);
`;

const FINDINGS = `/* What is wrong in a text of @NAME@, each with the line it is on. */
import type { Finding } from @'../../../../../core/platform/service/statement';
import { linesOf, type ToolDocument } from @'../document';

/* longer lines are hard to read beside anything else */
const MOST = 400;

/** What is wrong in a text, each with the line it is on. */
export function findingsOf(text: ToolDocument): Finding[] {
  return linesOf(text).flatMap((line, at): Finding[] =>
    line.length > MOST
      ? [{ message: 'The line is longer than ' + MOST + ' characters.', severity: 'warning', line: at + 1 }]
      : [],
  );
}
`;

const STARTER = `/* What a new item of @NAME@ starts with. */
import type { ToolDocument } from @'../document';

export const newExampleFile = (name: string): ToolDocument => '# ' + name + '\\n\\nWrite here.\\n';
export const newEmptyFile = (_name: string): ToolDocument => '';
`;

const CLIENT = `/* What @NAME@ says of itself to the pages (src/core/client/contract/statement.ts, ToolClient). */
import type { ToolClient } from @'../../../../../core/client/contract/statement';
import { language } from @'./language';
import { shows, view } from @'./view';

export const tool = { view, shows, language } satisfies ToolClient;
`;

const VIEW = `/* The page of @NAME@: Plicea's own code editor, with search, Undo, and the colours of its language (language.ts). */
import type { Tool } from @'../../../../../core/client/portal/tool/kit';
import { language } from @'./language';

export const view: Tool = (area, item, host) => {
  host.shell.text(area, item, language);
};
/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text'] as const;
`;

const LANGUAGE = `/* How the code editor colours a text of @NAME@ (src/core/platform/client/language.ts): its words, its comments and its
   keys. A grammar says more than that where the language needs it. */
import type { Language } from @'../../../../../core/platform/client/language';

export const language: Language = {
  endings: @ENDINGS@,
  words: 'true|false|null',
  comment: /^(.*?)(?<!\\S)(#.*)$/,
  keys: true,
};
`;

const CHECKS = `/* What is wrong in a file of @NAME@: the service checks it whenever the file changes, whoever changed it, and the
   Problems list what it finds. */
import type { FindingChecks } from @'../../../../../../core/platform/service/statement';
import { findingsOf } from @'../../format/findings';

export const checks: FindingChecks = ({ text }) => findingsOf(text);
`;

const COLLABORATE = `/* How @NAME@ is shared by a collaboration: as text, so that two people who type at once keep what both typed. */
import type { Sharing } from @'../../../../../ide/ide-collaboration/0.0.1/public';

export const form: Sharing = kit => kit.textForm('@SHORT@', 'adp/@TOOL@@@VERSION@', @Q_NAME@);
`;

const AGENT = `/* What @NAME@ offers the agent: the text, and the functions that write it as a person does in the editor. */
import type { AgentForm, AgentFunction } from @'../../../../../../core/platform/service/agent';
import { agentFunction, textArg, withMeta } from @'../../../../../../core/platform/service/agent-kit';
import { linesOf, type ToolDocument } from @'../../document';
import { findingsOf } from @'../../format/findings';

/** The text for the agent, with how many lines it has and what is wrong in it. */
export function describe(doc: ToolDocument): string {
  const found = findingsOf(doc).map(one => 'Line ' + (one.line ?? 1) + ': ' + one.message);
  return ['Text (' + linesOf(doc).length + ' lines):', '', doc, ...found].join('\\n');
}

const functions: ReadonlyArray<AgentFunction<ToolDocument>> = [
  agentFunction(
    'write_text',
    'Writes the whole text anew.',
    { text: { type: 'string', description: 'The whole text.' } },
    ['text'],
    (_before, args) => ({ document: textArg(args, 'text') + '\\n', said: 'Wrote the text.', label: 'Write' }),
  ),
  agentFunction(
    'replace_text',
    'Replaces a passage by another. The passage is given as the text has it, and has to be there once.',
    {
      find: { type: 'string', description: 'The passage as it is written.' },
      replace: { type: 'string', description: 'What goes in its place; left out, the passage is taken away.' },
    },
    ['find'],
    (before, args) => {
      const find = String(args.find);
      const count = before.split(find).length - 1;
      if (count !== 1) {
        throw new Error('The text has that passage ' + count + ' times: read it, and give a passage it has once.');
      }
      return {
        document: before.split(find).join(typeof args.replace === 'string' ? args.replace : ''),
        said: 'Replaced the passage.',
        label: 'Replace Text',
      };
    },
  ),
];

export const agent: AgentForm<ToolDocument> = {
  name: '@SHORT@',
  about: @Q_ABOUT@,
  read: source => source,
  write: doc => doc,
  describe,
  functions: withMeta(functions, {
    write_text: { title: 'Write the text', effect: { does: 'changes' }, when: 'Use replace_text for a part of it.' },
    replace_text: {
      title: 'Replace a passage',
      effect: { does: 'changes' },
      examples: [{ find: 'Write here.', replace: 'The first words.' }],
    },
  }),
};
`;

const TEST = `/* What a text of @NAME@ does: its checks, and the agent's functions. */
import assert from @'node:assert/strict';
import { test } from @'node:test';
import { newExampleFile } from @'../disk/starter';
import { findingsOf } from @'../format/findings';
import { agent } from @'../service/agent/agent';

test('nothing is wrong with what a new one starts with, and a line that is too long is found', () => {
  assert.deepEqual(findingsOf(newExampleFile('Example')), []);
  assert.equal(findingsOf('first\\n' + 'x'.repeat(500))[0]?.line, 2);
});

test('the agent replaces a passage that is there once', () => {
  const replace = agent.functions.find(one => one.name === 'replace_text');
  assert.equal(replace?.run('one two', { find: 'two', replace: 'three' }).document, 'one three');
  assert.throws(() => replace?.run('one one', { find: 'one' }), /2 times/);
});
`;

export const EDITOR: Texts = {
  'document.ts': DOCUMENT,
  'format/findings.ts': FINDINGS,
  'disk/starter.ts': STARTER,
  'client/client.ts': CLIENT,
  'client/view.ts': VIEW,
  'client/language.ts': LANGUAGE,
  'service/checks/checks.ts': CHECKS,
  'service/collaborate/collaborate.ts': COLLABORATE,
  'service/agent/agent.ts': AGENT,
  'tests/@TOOL@.test.ts': TEST,
};
