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
import type { AgentMessage, ConversationInfo, Done, Item } from '../views';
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

export class AgentStore {
  revision = 0;
  /* newest first */
  conversations: readonly ConversationInfo[] = [];
  /* what was said in the conversations that were asked for */
  private readonly said = new Map<string, readonly AgentMessage[]>();
  private readonly asked = new Set<string>();
  private readonly listeners = new Listeners();

  private readonly call: ProjectCall;

  constructor(
    link: Link,
    projectId: string,
    private readonly solution: SolutionStore,
  ) {
    this.call = link.of(projectId);
    /* only the Agent tool window shows a conversation, so the page as a whole is not told of a change in one */
    link.listen(
      'Agent',
      projectId,
      event => this.apply(event),
      () => this.load(),
      true,
    );
  }
  async load(): Promise<void> {
    const snapshot = await this.call(Agent.method.read);
    this.revision = snapshot.revision;
    this.conversations = snapshot.conversations.map(info);
    /* what was held of a conversation may be behind after a break: it is asked for again when it is shown */
    this.said.clear();
    this.listeners.tell();
  }

  conversation(id: string): ConversationInfo | undefined {
    return this.conversations.find(conversation => conversation.id === id);
  }
  /* What was said in a conversation: undefined while it is on its way. A part that gets undefined draws without it, and
     is told when it is there. */
  messages(id: string): readonly AgentMessage[] | undefined {
    const known = this.said.get(id);
    if (known || this.asked.has(id) || !this.conversation(id)) return known;
    this.asked.add(id);
    this.call(Agent.method.readConversation, { conversationId: id })
      .then(
        conversation => {
          this.said.set(
            id,
            conversation.messages.map(message => this.message(message)),
          );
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

  /* Says something to the agent, in a conversation or to start one, about an item when one is given. Gives the id of
     the conversation; the answer follows as a change. */
  async ask(text: string, conversationId = '', about?: Item): Promise<string> {
    return (
      await this.call(Agent.method.ask, {
        conversationId,
        text,
        aboutItemId: about?.id ?? '',
      })
    ).conversationId;
  }
  rename(id: string, title: string): Promise<Done> {
    return this.call(Agent.method.rename, { conversationId: id, title });
  }
  remove(id: string): Promise<Done> {
    return this.call(Agent.method.delete, { conversationId: id });
  }

  /* told when the list or a conversation changed, and when what was said in one has arrived */
  onChange(listener: () => void): () => void {
    return this.listeners.add(listener);
  }

  private apply(event: Event): void {
    if (event.revision <= this.revision) return;
    this.revision = event.revision;
    const change = fromBinary(AgentChangesSchema, event.changes);
    this.conversations = change.conversations.map(info);
    if (change.spoken?.about)
      this.said.set(
        change.spoken.about.id,
        change.spoken.messages.map(message => this.message(message)),
      );
    /* what is held of a conversation that is gone, or that has more in it than is held here, is let go */
    for (const [id, held] of this.said) {
      const now = this.conversation(id);
      if (!now || now.messages !== held.length) this.said.delete(id);
    }
    this.listeners.tell();
  }
  private message(message: KeptMessage): AgentMessage {
    return {
      id: message.id,
      mine: message.author === Author.USER,
      text: message.text,
      time: message.time,
      items: message.itemIds.map(id => this.solution.byId(id)).filter((item): item is Item => !!item),
      steps: message.steps,
    };
  }
}
