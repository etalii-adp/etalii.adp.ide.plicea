/* The conversations a person has with the agent about a project (etalii.adp spec 115, T001): the calls of the Agent
   store, answered for every agent alike. A question shows in its conversation at once; the answer follows as a change
   when the agent gives it, and a failure is said as the agent's answer, so that no conversation answers for ever. The
   conversations of a project are kept in the data folder of the program, as the window's state is, so that a page
   loaded again, or the program started again, has them. What an agent answers is the agent's own (Answerer): the
   example agent's (example/agent.ts), or the one a person set in Settings › Agent (connected.ts). */
import { join } from 'node:path';
import { create, fromJson, toJson, type JsonValue } from '@bufbuild/protobuf';
import { Refused } from '../../../storage/backend';
import {
  Agent,
  AgentChangesSchema,
  AgentMessageSchema,
  Author,
  ConversationSchema,
  ConversationSummarySchema,
  MentionSchema,
  type AgentMessage,
  type Conversation,
  type Mention,
} from '../../../storage/gen/adp/storage/v1/agent_pb';
import { newShortGuid } from '../../../storage/ids';
import type { Call } from '../../common/core';
import type { Answer, Answerer, Answering, Opened, SaidSoFar } from '../stores/faces';

export type { Answer, Answerer, Answering, SaidSoFar };
import type { Workspace } from '../stores/shared';
import { readKept, writeKept } from '../system';
import { ignored } from '../../../log';
import { present } from '../../../platform/present';

/* how much of a question is its conversation's title, and how much of a message a list shows */
export const TITLE = 56;
export const LAST = 90;
/* the most of the name of a picked part the agent is told */
const PART = 200;
/* the most documents and items one question adds with @ */
const MENTIONS = 20;
/* the agent itself, as the one who caused a change */
const AGENT: Call = { id: '', user: 'Agent' };
/* what an answer the person stopped ends with */
export const STOPPED = '(Stopped.)';

/* how often what an agent said so far is told to the windows, at most */
const PARTIAL_MS = 120;

/* a text cut at a word, with a mark that there was more */
export const cut = (text: string, length: number): string => {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length <= length
    ? line
    : line
        .slice(0, line.lastIndexOf(' ', length) > length / 2 ? line.lastIndexOf(' ', length) : length)
        .replace(/(?<![\s.,:;])[\s.,:;]+$/, '') + '…';
};
const clock = (): string => {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
};

/* adds a message to a conversation, and keeps when and what was said last for the list of conversations */
function say(
  conversation: Conversation,
  author: Author,
  text: string,
  itemIds: string[],
  steps: string[] = [],
  mentions: Mention[] = [],
): void {
  const about = present(conversation.about, 'conversation.about');
  const time = clock();
  conversation.messages.push(
    create(AgentMessageSchema, { id: newShortGuid(), author, text, time, itemIds, steps, mentions }),
  );
  about.day = 'Today';
  about.time = time;
  about.messages = conversation.messages.length;
  about.last = cut(text, LAST);
}

/* the conversations of one project, and how often they were told */
interface Talk {
  revision: number;
  conversations: Conversation[];
}

/** Answers the calls of the Agent store on the workspace's server, each answer the answerer's. */
export function serveConversations(workspace: Workspace, answerer: Answerer): void {
  const { server } = workspace;
  const talks = new Map<string, Promise<Talk>>();
  const writing = new Map<string, Promise<void>>();
  /* where the conversations of a project are kept */
  const keptOf = (projectId: string): string => join(workspace.folders.data, 'agent', `${projectId}.json`);
  const opened = (request: { projectId: string }, call: Call): Promise<Opened> =>
    workspace.opened.of(call, request.projectId);

  /* the conversations of a project: those that are kept, or those it starts with */
  const talkOf = (project: Opened): Promise<Talk> => {
    const id = project.disk.id;
    let talk = talks.get(id);
    if (!talk) {
      talk = (async () => {
        const kept = await readKept(keptOf(id));
        if (kept) {
          try {
            const conversations = (JSON.parse(kept) as JsonValue[]).map(one =>
              fromJson(ConversationSchema, one, { ignoreUnknownFields: true }),
            );
            const told: Talk = { revision: 1, conversations };
            /* a conversation that was answering when the program stopped is answered by nobody now, unless the agent
               answers it again */
            for (const conversation of conversations) {
              if (present(conversation.about, 'conversation.about').answering) {
                if (answerer.resumes) {
                  setTimeout(() => void answerAgain(project, told, conversation));
                } else {
                  present(conversation.about, 'conversation.about').answering = false;
                }
              }
            }
            return told;
          } catch (error) {
            /* what nobody could have kept: the conversations a project starts with */ ignored(
              'workspace/conversations',
            )(error);
          }
        }
        return { revision: 1, conversations: (await answerer.seed?.(project)) ?? [] };
      })();
      talks.set(id, talk);
    }
    return talk;
  };
  const conversationOf = (talk: Talk, id: string): Conversation => {
    const found = talk.conversations.find(conversation => present(conversation.about, 'conversation.about').id === id);
    if (!found) {
      throw new Refused('gone', 'That conversation is no longer there.');
    }
    return found;
  };
  /* keeps the conversations of a project, and tells the windows that have it open that they changed: which there are,
     what was said, which one is gone */
  const tell = (project: Opened, talk: Talk, call: Call, spoken?: Conversation, deletedId = '', keep = true): void => {
    const { disk } = project;
    if (keep) {
      const all = JSON.stringify(talk.conversations.map(conversation => toJson(ConversationSchema, conversation)));
      const before = writing.get(disk.id) ?? Promise.resolve();
      writing.set(
        disk.id,
        before.then(() => writeKept(keptOf(disk.id), all)).catch(ignored('the conversations with the agent')),
      );
    }
    server.emit('Agent', disk.id, ++talk.revision, call, AgentChangesSchema, connection =>
      connection.holds(disk.id, disk.root.id)
        ? {
            conversations: talk.conversations.map(conversation => present(conversation.about, 'conversation.about')),
            spoken,
            deletedId,
          }
        : null,
    );
  };

  /* the answers being worked on, each with what stops it where the person asks */
  const running = new Map<Conversation, AbortController>();

  /* The agent's answer to a question, said in its conversation when it is still there; a failure is its answer too.
     What it says while it answers shows as it comes, in a message of its own that grows, told to the windows at most
     every PARTIAL_MS and kept once the answer is whole. */
  const answer = async (
    project: Opened,
    talk: Talk,
    conversation: Conversation,
    answering: Answering,
    asked: string,
    aboutId: string,
    part = '',
  ): Promise<void> => {
    let growing: AgentMessage | undefined;
    let told = 0;
    let later: ReturnType<typeof setTimeout> | undefined;
    const tellSoon = (): void => {
      if (later) {
        return;
      }
      later = setTimeout(
        () => {
          later = undefined;
          told = Date.now();
          if (
            talk.conversations.includes(conversation) &&
            present(conversation.about, 'conversation.about').answering
          ) {
            tell(project, talk, AGENT, conversation, '', false);
          }
        },
        Math.max(0, told + PARTIAL_MS - Date.now()),
      );
    };
    const partial: SaidSoFar = (text, steps) => {
      if (!present(conversation.about, 'conversation.about').answering || !talk.conversations.includes(conversation)) {
        return;
      }
      if (!growing) {
        say(conversation, Author.AGENT, text, [], [...steps]);
        growing = conversation.messages.at(-1);
      } else {
        growing.text = text;
        growing.steps = [...steps];
        present(conversation.about, 'conversation.about').last = cut(text, LAST);
      }
      tellSoon();
    };
    const stop = new AbortController();
    running.set(conversation, stop);
    const said = await answering(conversation, asked, aboutId, partial, part, stop.signal).catch(
      (error: unknown): Answer => ({
        text: error instanceof Error ? error.message : String(error),
        itemIds: [],
        steps: [],
      }),
    );
    if (later) {
      clearTimeout(later);
    }
    if (running.get(conversation) === stop) {
      running.delete(conversation);
    }
    /* the person stopped it: the conversation was closed then, with what the agent had said so far */
    if (stop.signal.aborted) {
      return;
    }
    /* an answer that arrives after the program stopped the project is not kept: the conversation stays as it was left,
       answering, and the part that starts again answers it */
    if (project.stopped || !talk.conversations.includes(conversation)) {
      return;
    }
    const text = said.text || 'The agent said nothing.';
    if (growing && conversation.messages.includes(growing)) {
      growing.text = text;
      growing.steps = said.steps;
      growing.itemIds = said.itemIds;
      present(conversation.about, 'conversation.about').last = cut(text, LAST);
    } else {
      say(conversation, Author.AGENT, text, said.itemIds, said.steps);
    }
    present(conversation.about, 'conversation.about').answering = false;
    tell(project, talk, AGENT, conversation);
  };

  /* the question a conversation was left answering, answered again: by nobody where the agent refuses now */
  const answerAgain = async (project: Opened, talk: Talk, conversation: Conversation): Promise<void> => {
    const asked = [...conversation.messages].reverse().find(message => message.author === Author.USER);
    const answering = await answerer.prepare(project, AGENT).catch(ignored('workspace/conversations'));
    if (asked && answering) {
      return answer(project, talk, conversation, answering, asked.text, asked.itemIds[0] ?? '');
    }
    present(conversation.about, 'conversation.about').answering = false;
    tell(project, talk, AGENT, conversation);
  };

  server.on(
    Agent.method.read,
    async (request, call) => {
      const talk = await talkOf(await opened(request, call));
      return {
        revision: talk.revision,
        conversations: talk.conversations.map(conversation => present(conversation.about, 'conversation.about')),
      };
    },
    true,
  );
  server.on(Agent.method.readConversation, async (request, call) =>
    conversationOf(await talkOf(await opened(request, call)), request.conversationId),
  );
  server.on(Agent.method.ask, async (request, call) => {
    const project = await opened(request, call);
    const talk = await talkOf(project);
    const text = request.text.trim();
    if (!text) {
      throw new Refused('empty', 'There is nothing to ask yet.');
    }
    const found = request.conversationId
      ? conversationOf(talk, request.conversationId)
      : create(ConversationSchema, {
          about: create(ConversationSummarySchema, { id: newShortGuid(), title: cut(text, TITLE) }),
        });
    if (present(found.about, 'found.about').answering) {
      throw new Refused('busy', 'The agent is still answering. Ask again when it is done.');
    }
    const answering = await answerer.prepare(project, call);
    /* the conversation that was spoken in last is the first of the list */
    talk.conversations = [found, ...talk.conversations.filter(conversation => conversation !== found)];
    const aboutId = project.disk.node(request.aboutItemId) ? request.aboutItemId : '';
    /* what the question added with @: documents of the project as they are, a few at the most */
    const mentions = request.mentions
      .filter(one => !!project.disk.node(one.itemId) && !!one.key)
      .slice(0, MENTIONS)
      .map(one =>
        create(MentionSchema, {
          itemId: one.itemId,
          key: cut(one.key, PART),
          name: cut(one.name, PART),
          document: cut(one.document, PART),
        }),
      );
    say(
      found,
      Author.USER,
      text,
      [...new Set([...(aboutId ? [aboutId] : []), ...mentions.map(one => one.itemId)])],
      [],
      mentions,
    );
    present(found.about, 'found.about').answering = true;
    tell(project, talk, call, found);
    void answer(project, talk, found, answering, text, aboutId, aboutId ? cut(request.aboutPart.trim(), PART) : '');
    return { conversationId: present(found.about, 'found.about').id };
  });
  /* the person stops the agent answering: the answer ends with what it said so far, marked as stopped, and the
     conversation takes questions again; the agent is told to stop working on it */
  server.on(Agent.method.stop, async (request, call) => {
    const project = await opened(request, call);
    const talk = await talkOf(project);
    const found = conversationOf(talk, request.conversationId);
    if (!present(found.about, 'found.about').answering) {
      return {};
    }
    running.get(found)?.abort();
    running.delete(found);
    const last = found.messages.at(-1);
    if (last?.author === Author.AGENT) {
      last.text = last.text ? `${last.text}\n\n${STOPPED}` : STOPPED;
      present(found.about, 'found.about').last = cut(last.text, LAST);
    } else {
      say(found, Author.AGENT, STOPPED, [], []);
    }
    present(found.about, 'found.about').answering = false;
    tell(project, talk, call, found);
    return {};
  });
  server.on(Agent.method.rename, async (request, call) => {
    const project = await opened(request, call);
    const talk = await talkOf(project);
    const found = conversationOf(talk, request.conversationId);
    const title = request.title.trim();
    if (!title) {
      throw new Refused('empty', 'A conversation needs a title.');
    }
    present(found.about, 'found.about').title = cut(title, TITLE);
    tell(project, talk, call, found);
    return {};
  });
  server.on(Agent.method.delete, async (request, call) => {
    const project = await opened(request, call);
    const talk = await talkOf(project);
    const found = conversationOf(talk, request.conversationId);
    talk.conversations = talk.conversations.filter(conversation => conversation !== found);
    answerer.forget?.(present(found.about, 'found.about').id);
    tell(project, talk, call, undefined, present(found.about, 'found.about').id);
    return { message: `Deleted the conversation "${present(found.about, 'found.about').title}"` };
  });
}
