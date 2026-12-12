/* What a Markdown document offers the agent a person set (service/agent/agent.ts; an experiment): its outline and
   text, and the functions that write a section, replace a passage and add text. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agent } from '../service/agent/agent';

const run = (doc: string, name: string, args: Record<string, unknown>) => {
  const one = agent.functions.find(fn => fn.name === name);
  assert.ok(one, name);
  return one.run(doc, args);
};
const START = '# Plan\n\nIntro.\n\n## Goals\n\nOld goals.\n\n### Detail\n\nMore.\n\n## Risks\n\nNone.\n';

test('the agent writes a section up to the next heading of its level, adds one, and replaces a passage', () => {
  assert.match(agent.describe(START), /^Outline \(4 headings\):\n- Plan\n {2}- Goals\n {4}- Detail\n {2}- Risks\n/);
  const goals = run(START, 'write_section', { heading: 'goals', text: 'New goals.' }).document!;
  assert.equal(goals, '# Plan\n\nIntro.\n\n## Goals\n\nNew goals.\n\n## Risks\n\nNone.\n');
  const risks = run(goals, 'write_section', { heading: 'Risks', text: 'Two.' }).document!;
  assert.equal(risks.endsWith('## Risks\n\nTwo.\n'), true);
  const added = run(risks, 'write_section', { heading: 'Owners', text: 'Dana.', level: 2 }).document!;
  assert.equal(added.endsWith('## Risks\n\nTwo.\n\n## Owners\n\nDana.\n'), true);
  const replaced = run(added, 'replace_text', { find: 'Dana.', replace: 'Lee.' });
  assert.equal(replaced.said, 'Replaced the passage.');
  assert.throws(() => run(START, 'replace_text', { find: '\n\n', replace: ' ' }), /has that passage \d+ times/);
  assert.throws(() => run(START, 'replace_text', { find: 'absent' }), /does not have that passage/);
  assert.equal(run('', 'append_text', { text: 'Hello' }).document, 'Hello\n');
});
