/* The agent: the conversations a user has with it about the project, the ones that are over included. The list is read
   when the project opens; what was said in a conversation is read when it is asked for. The agent's answer arrives as a
   change a moment after the question, so a part that shows a conversation asks to be told. */
import { fromBinary } from '@bufbuild/protobuf';
import {
  Agent,
  AgentChangesSchema,
  Author,
  type AgentMessage as KeptMessage,
  type ConversationSummary,
} from '../gen/adp/storage/v1/agent_pb';
import type { Event } from '../gen/adp/storage/v1/envelope_pb';
import type { Link, ProjectCall } from '../link';
import { Listeners } from '../listeners';
import type { AgentMessage, ConversationInfo, Done } from '../views/documents';
import type { Item } from '../views';
import type { SolutionStore } from './solution';

const info = (summary: ConversationSummary): ConversationInfo => ({
  id: summary.id,
  title: summary.title,
  day: summary.day,
  time: summary.time,
  messages: summary.messages,
  last: summary.last,
  answering: summary.answering,
});

/* The conversations with the agent and what was said in each. */
export class AgentStore {
  revision = 0;
  /* newest first */
  conversations: readonly ConversationInfo[] = [];
  /* what was said in the conversations that were asked for */
  private readonly said = new Map<string, readonly AgentMessage[]>();
  /* the same as it was sent, for the items a message names that arrive later */
  private readonly sent = new Map<string, readonly KeptMessage[]>();
  private readonly asked = new Set<string>();
  private readonly listeners = new Listeners();

  private readonly call: ProjectCall;
  /* a call that reads: it waits for no other store */
  private readonly reads: ProjectCall;

  private readonly solution: SolutionStore;

  constructor(link: Link, projectId: string, solution: SolutionStore) {
    this.solution = solution;

    this.call = link.of(projectId);
    this.reads = link.of(projectId, true);
    /* only the Agent tool window shows a conversation, so the page as a whole is not told of a change in one */
    link.listen(
      'Agent',
      projectId,
      event => {
        this.apply(event);
      },
      () => this.load(),
      true,
    );
    solution.onArrived(() => {
      for (const [id, messages] of this.sent) {
        if (this.said.has(id)) {
          this.keep(id, messages);
        }
      }
      this.listeners.tell();
    });
  }
  private keep(id: string, messages: readonly KeptMessage[]): void {
    this.sent.set(id, messages);
    this.said.set(
      id,
      messages.map(message => this.message(message)),
    );
  }
  async load(): Promise<void> {
    const snapshot = await this.reads(Agent.method.read);
    this.revision = snapshot.revision;
    this.conversations = snapshot.conversations.map(info);
    /* what was held of a conversation may be behind after a break: it is asked for again when it is shown */
    this.said.clear();
    this.sent.clear();
    this.listeners.tell();
  }

  conversation(id: string): ConversationInfo | undefined {
    return this.conversations.find(conversation => conversation.id === id);
  }
  /* What was said in a conversation: undefined while it is on its way. A part that gets undefined draws without it, and
     is told when it is there. */
  messages(id: string): readonly AgentMessage[] | undefined {
    const known = this.said.get(id);
    if (known || this.asked.has(id) || !this.conversation(id)) {
      return known;
    }
    this.asked.add(id);
    this.call(Agent.method.readConversation, { conversationId: id })
      .then(
        conversation => {
          this.keep(id, conversation.messages);
        },
        () => {
          /* gone, or the storage is away: it is asked for again when it is shown again */
        },
      )
      .finally(() => {
        this.asked.delete(id);
        this.listeners.tell();
      });
    return undefined;
  }

  /* Says something to the agent, in a conversation or to start one, about an item when one is given, the part of it that was picked in its tool, and the documents and items added with @. Gives the id of
     the conversation; the answer follows as a change. */
  async ask(
    text: string,
    conversationId = '',
    about?: Item,
    part = '',
    mentions: ReadonlyArray<{ itemId: string; key: string; name: string; document: string }> = [],
  ): Promise<string> {
    return (
      await this.call(Agent.method.ask, {
        conversationId,
        text,
        aboutItemId: about?.id ?? '',
        aboutPart: about ? part : '',
        mentions: [...mentions],
      })
    ).conversationId;
  }
  rename(id: string, title: string): Promise<Done> {
    return this.call(Agent.method.rename, { conversationId: id, title });
  }
  /* stops the agent answering in a conversation; what it said so far stays */
  stop(id: string): Promise<Done> {
    return this.call(Agent.method.stop, { conversationId: id });
  }
  remove(id: string): Promise<Done> {
    return this.call(Agent.method.delete, { conversationId: id });
  }

  /* told when the list or a conversation changed, and when what was said in one has arrived */
  onChange(listener: () => void): () => void {
    return this.listeners.add(listener);
  }

  private apply(event: Event): void {
    if (event.revision <= this.revision) {
      return;
    }
    this.revision = event.revision;
    const change = fromBinary(AgentChangesSchema, event.changes);
    this.conversations = change.conversations.map(info);
    if (change.spoken?.about) {
      this.keep(change.spoken.about.id, change.spoken.messages);
    }
    /* what is held of a conversation that is gone, or that has more in it than is held here, is let go */
    for (const [id, held] of this.said) {
      const now = this.conversation(id);
      if (!now || now.messages !== held.length) {
        this.said.delete(id);
        this.sent.delete(id);
      }
    }
    this.listeners.tell();
  }
  private message(message: KeptMessage): AgentMessage {
    return {
      id: message.id,
      mine: message.author === Author.USER,
      text: message.text,
      time: message.time,
      items: message.itemIds.map(id => this.solution.seek(id)).filter((item): item is Item => !!item),
      steps: message.steps,
    };
  }
}
