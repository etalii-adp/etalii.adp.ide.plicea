/* What a person added to a conversation with @ (the agent's window, ide-links' picker): every document and item named
   once, however often it was added, in words the model reads beside its tools. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { create } from '@bufbuild/protobuf';
import {
  AgentMessageSchema,
  Author,
  ConversationSchema,
  MentionSchema,
} from '../../src/core/storage/gen/adp/storage/v1/agent_pb';
import { mentionedIn } from '../../src/core/service/workspace/agent/tools/agent-tools';

const PILOT = create(MentionSchema, {
  itemId: 'doc1',
  key: 'k3x9p2aq7m',
  name: 'Pilot starts',
  document: 'Milestones',
});
const RISKS = create(MentionSchema, { itemId: 'doc2', key: '@', name: 'Risks', document: 'Risks' });

test('the documents and items added with @ are named once to the model, and nothing where none was added', () => {
  const said = (mentions: Array<typeof PILOT>) =>
    create(AgentMessageSchema, { author: Author.USER, text: 'What threatens @Pilot starts', mentions });
  assert.equal(mentionedIn(create(ConversationSchema, { messages: [said([])] })), '');
  const text = mentionedIn(create(ConversationSchema, { messages: [said([PILOT]), said([PILOT, RISKS])] }));
  assert.equal(text.match(/Pilot starts/g)?.length, 1);
  assert.match(text, /- "Pilot starts" in the document "Milestones" \(item doc1\), its key there k3x9p2aq7m/);
  assert.match(text, /- the document "Risks" \(item doc2\)/);
});
