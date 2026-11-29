/* The calls of the Agent store: the conversations a user has with the agent about a project. The agent here reads the
   project as it is, the hierarchy, what validation found and what git says, and answers from that; it changes nothing.
   Its answer comes a moment after the question, as a change. */
import { create, fromBinary } from '@bufbuild/protobuf';
import { Refused } from '../../../backend';
import {
  Agent,
  AgentChangesSchema,
  AgentMessageSchema,
  Author,
  ConversationSchema,
  ConversationSummarySchema,
  KeptAgentSchema,
  type Conversation,
  type KeptAgent,
} from '../../../gen/adp/storage/v1/agent_pb';
import { ChangeState } from '../../../gen/adp/storage/v1/git_pb';
import { KeptProjectSchema } from '../../../gen/adp/storage/v1/kept_pb';
import type { Item } from '../../../gen/adp/storage/v1/solution_pb';
import { RunState, Severity } from '../../../gen/adp/storage/v1/status_pb';
import { newShortGuid } from '../../../ids';
import type { Call, ProjectState, World } from './core';
import { childrenOf, gitOf, inSentence, kindOf, parentOf, subtree } from './project';

/* how much of a question is its conversation's title, and how much of a message a list shows */
const TITLE = 56;
const LAST = 90;
/* how many things an answer names before it says how many more there are */
const NAMED = 6;

/* the agent itself, as the one who caused a change */
const AGENT: Call = { id: '', user: 'Agent' };

const agentOf = (state: ProjectState): KeptAgent => (state.kept.agent ??= create(KeptAgentSchema, { revision: 1 }));
const conversation = (state: ProjectState, id: string): Conversation => {
  const found = agentOf(state).conversations.find(conversation => conversation.about!.id === id);
  if (!found) throw new Refused('gone', 'That conversation is no longer there.');
  return found;
};
/* a text cut at a word, with a mark that there was more */
const cut = (text: string, length: number): string => {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length <= length
    ? line
    : line
        .slice(0, line.lastIndexOf(' ', length) > length / 2 ? line.lastIndexOf(' ', length) : length)
        .replace(/[\s.,:;]+$/, '') + '…';
};
const clock = (): string => {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
};

/* adds a message to a conversation, and keeps when and what was said last for the list of conversations */
function say(conversation: Conversation, author: Author, text: string, itemIds: string[], steps: string[] = []): void {
  const about = conversation.about!;
  const time = clock();
  conversation.messages.push(create(AgentMessageSchema, { id: newShortGuid(), author, text, time, itemIds, steps }));
  about.day = 'Today';
  about.time = time;
  about.messages = conversation.messages.length;
  about.last = cut(text, LAST);
}

/* tells the pages that the conversations of a project changed: which there are, what was said, which one is gone */
export function tellAgent(world: World, state: ProjectState, call: Call, spoken?: Conversation, deletedId = ''): void {
  const agent = agentOf(state);
  agent.revision++;
  world.server.talked.add(state.id);
  world.server.emit('Agent', state.id, agent.revision, call, AgentChangesSchema, {
    conversations: agent.conversations.map(conversation => conversation.about!),
    spoken,
    deletedId,
  });
}

/* What another window of the same user kept of the conversations takes the place of what is here, and this window's
   stores are told. */
export function adoptAgent(world: World, state: ProjectState, bytes: Uint8Array, call: Call): void {
  const theirs = fromBinary(KeptProjectSchema, bytes).agent;
  if (!theirs) return;
  theirs.revision = Math.max(theirs.revision, agentOf(state).revision);
  state.kept.agent = theirs;
  tellAgent(world, state, call);
}

/* A question that was kept without its answer, because the page was left before the agent was done, is answered now. */
export function settleAgent(world: World, state: ProjectState): void {
  for (const conversation of agentOf(state).conversations) {
    if (!conversation.about!.answering) continue;
    const asked = [...conversation.messages].reverse().find(message => message.author === Author.USER);
    answer(world, state.id, conversation.about!.id, asked?.text ?? '', asked?.itemIds[0] ?? '');
  }
}

const plural = (count: number, one: string, many = one + 's'): string => `${count} ${count === 1 ? one : many}`;
const has = (text: string, ...words: string[]): boolean => words.some(word => text.includes(word));
/* a list in a sentence: "a, b and c", and how many more there are past the first few */
function listed(names: string[]): string {
  const shown = names.slice(0, NAMED);
  const more = names.length - shown.length;
  if (more) return `${shown.join(', ')} and ${more} more`;
  return shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}` : (shown[0] ?? '');
}
const SEVERITY_WORD: Record<number, string> = {
  [Severity.ERROR]: 'Error',
  [Severity.WARNING]: 'Warning',
  [Severity.INFO]: 'Note',
};
/* the words of a question that say nothing about what is looked for */
const SMALL = new Set([
  'the',
  'and',
  'for',
  'are',
  'was',
  'where',
  'find',
  'search',
  'which',
  'what',
  'that',
  'this',
  'with',
  'does',
  'have',
  'has',
  'all',
  'any',
  'item',
  'items',
  'called',
  'named',
  'show',
  'list',
  'can',
  'you',
  'there',
  'project',
  'solution',
  'about',
  'from',
  'use',
  'uses',
  'used',
]);

interface Answer {
  text: string;
  itemIds: string[];
  steps: string[];
}

/* what the agent says to a question, from the project as it is */
function compose(world: World, state: ProjectState, asked: string, aboutId: string): Answer {
  const question = asked.toLowerCase();
  const root = state.items.get(state.kept.solution!.rootId)!;
  const about = state.items.get(aboutId);
  const git = state.kept.git!;
  const status = state.kept.status!;
  const items = [...state.items.values()].filter(item => item.parentId && !kindOf(world, item).storedInside);
  const problems = status.problems
    .filter(problem => state.items.has(problem.itemId))
    .sort((a, b) => a.severity - b.severity);
  const count = (severity: Severity): number => problems.filter(problem => problem.severity === severity).length;
  const name = (id: string): string => state.items.get(id)?.name ?? '';
  const label = (item: Item): string => inSentence(kindOf(world, item));
  const steps = [`Read the hierarchy of ${root.name}: ${plural(items.length, 'item')}`];
  const found = `${plural(count(Severity.ERROR), 'error')}, ${plural(count(Severity.WARNING), 'warning')} and ${plural(count(Severity.INFO), 'note')}`;

  if (has(question, 'problem', 'error', 'warning', 'wrong', 'broken', 'validat', 'fix', 'issue')) {
    steps.push('Read what validation found');
    const under = about && about !== root ? new Set(subtree(state, about).map(item => item.id)) : null;
    const here = under ? problems.filter(problem => under.has(problem.itemId)) : [];
    const shown = here.length ? here : problems;
    const where = here.length ? `under ${about!.name}` : `in ${root.name}`;
    if (!shown.length) return { text: `Validation finds no problems in ${root.name}.`, itemIds: [], steps };
    const lines = shown
      .slice(0, NAMED)
      .map(problem => `• ${SEVERITY_WORD[problem.severity] ?? 'Note'}, ${name(problem.itemId)}: ${problem.message}`);
    const more = shown.length > NAMED ? `\nAnd ${shown.length - NAMED} more in the Problems tool window.` : '';
    const first = shown[0];
    const lead = here.length
      ? `Validation finds ${plural(here.length, 'problem')} ${where}:`
      : `Validation finds ${found} ${where}:`;
    return {
      text: `${lead}\n${lines.join('\n')}${more}\n\nI would start with ${name(first.itemId)}: ${first.severity === Severity.ERROR ? 'an error keeps it from being released' : 'it is the most serious one that is left'}.`,
      itemIds: [...new Set(shown.slice(0, NAMED).map(problem => problem.itemId))],
      steps,
    };
  }

  /* who did what is a question for the log, also when it says "changed" */
  const lately = has(question, 'who ', 'lately', 'history', 'the log', 'recent');
  if (!lately && has(question, 'uncommitted', 'not committed', 'change', 'diff', 'pending', 'modified')) {
    steps.push(`Read the changes on ${git.branch}`);
    const changed = git.changes.filter(change => state.items.has(change.itemId));
    if (!changed.length) return { text: `Nothing is waiting to be committed on ${git.branch}.`, itemIds: [], steps };
    const added = changed.filter(group => group.files.some(file => file.state === ChangeState.ADDED)).length;
    const files = changed.reduce((count, group) => count + group.files.length, 0);
    const behind = git.behind
      ? ` The branch is ${plural(git.behind, 'commit')} behind ${git.upstream}, so pull before you push.`
      : '';
    return {
      text: `${plural(changed.length, 'item has', 'items have')} changes that are not committed on ${git.branch}, in ${plural(files, 'file')}: ${listed(changed.map(group => name(group.itemId)))}.${added ? ` ${plural(added, 'of them is', 'of them are')} new.` : ''}${behind}`,
      itemIds: changed.slice(0, NAMED).map(group => group.itemId),
      steps,
    };
  }

  if (lately || has(question, 'commit')) {
    steps.push(`Read the log of ${git.branch}`);
    const last = git.commits.slice(0, 5);
    if (!last.length) return { text: `There are no commits on ${git.branch} yet.`, itemIds: [], steps };
    return {
      text: `The last ${plural(last.length, 'commit')} on ${git.branch}:\n${last.map(commit => `• ${commit.message} (${commit.author}, ${commit.when})`).join('\n')}`,
      itemIds: [
        ...new Set(
          last.flatMap(commit => commit.touched.map(touched => touched.itemId)).filter(id => state.items.has(id)),
        ),
      ].slice(0, NAMED),
      steps,
    };
  }

  if (has(question, 'where', 'find', 'search', 'which')) {
    const words = question.split(/[^\p{L}\p{N}]+/u).filter(word => word.length > 2 && !SMALL.has(word));
    steps.push('Searched the names of the items');
    /* a name that has more of the words comes first, then one that has them as whole words, then the shorter name */
    const score = (item: Item): number => {
      const name = item.name.toLowerCase();
      const whole = name.split(/[^\p{L}\p{N}]+/u);
      return (
        words.filter(word => name.includes(word)).length * 100 +
        words.filter(word => whole.includes(word)).length * 10 -
        name.length / 100
      );
    };
    const hits = words.length
      ? items
          .filter(item => words.some(word => item.name.toLowerCase().includes(word)))
          .sort((a, b) => score(b) - score(a))
      : [];
    if (!hits.length)
      return {
        text: words.length
          ? `Nothing in ${root.name} has ${listed(words.map(word => `"${word}"`))} in its name.`
          : 'Tell me a word of its name and I look for it.',
        itemIds: [],
        steps,
      };
    const lines = hits
      .slice(0, NAMED)
      .map(hit => `• ${hit.name}, ${label(hit)} in ${parentOf(state, hit)?.name ?? root.name}`);
    return {
      text: `${plural(hits.length, 'item has', 'items have')} that in ${hits.length === 1 ? 'its name' : 'their names'}:\n${lines.join('\n')}${hits.length > NAMED ? `\nAnd ${hits.length - NAMED} more.` : ''}`,
      itemIds: hits.slice(0, NAMED).map(hit => hit.id),
      steps,
    };
  }

  if (has(question, 'run', 'deploy', 'release', 'environment', 'staging', 'production')) {
    steps.push('Read the environments and what was started');
    const target = state.items.get(status.defaultRunId);
    const running = status.runs.filter(run => run.state === RunState.RUNNING || run.state === RunState.QUEUED);
    const environments = status.environments.length
      ? status.environments
          .map(environment => `${environment.name} is ${environment.healthy ? 'healthy' : 'not healthy'}`)
          .join(', ') + '.'
      : 'No environment reports its state yet.';
    const errors = count(Severity.ERROR)
      ? ` Validation still finds ${plural(count(Severity.ERROR), 'error')}, which I would clear before a release.`
      : '';
    return {
      text: `${environments}${target ? ` The run button starts ${target.name}.` : ''}${running.length ? ` Started and not done: ${listed(running.map(run => run.label))}.` : ' Nothing is running now.'}${errors}`,
      itemIds: target ? [target.id] : [],
      steps,
    };
  }

  if (has(question, 'add', 'create', 'new ', 'make', 'build', 'generate')) {
    const level = about && about.container ? about : about ? (parentOf(state, about) ?? root) : root;
    const kind = kindOf(world, level);
    const takes = (
      level.accepts.length ? level.accepts : kind.takes.length ? kind.takes : world.catalogue.defaultAccepts
    )
      .map(kind => world.kinds.get(kind)?.label)
      .filter((label): label is string => !!label);
    steps.push(`Read what ${level.name} takes`);
    return {
      text: `${level.name} takes ${plural(takes.length, 'kind')} of item: ${takes.join(', ')}.\n\nNew, in the Explorer's menu on ${level.name}, adds one. It starts empty and opens in its tool, and it shows among the changes until it is committed.`,
      itemIds: [level.id],
      steps,
    };
  }

  if (about && about !== root) {
    const kind = kindOf(world, about);
    const children = childrenOf(state, about);
    const tracked = gitOf(state, about);
    const on = problems.filter(problem => problem.itemId === about.id);
    const path: string[] = [];
    for (let ancestor = parentOf(state, about); ancestor; ancestor = parentOf(state, ancestor))
      path.unshift(ancestor.name);
    steps.push(`Read ${about.name}`);
    const word = world.catalogue.words[kind.tool];
    const parts = [
      `${about.name} is ${/^[aeiou]/i.test(label(about)) ? 'an' : 'a'} ${label(about)} in ${path.join(' › ')}.`,
    ];
    if (about.link)
      parts.push(`It comes from ${about.link.repository} at ${about.link.ref}, and what is in it is read-only here.`);
    if (children.length)
      parts.push(`It holds ${plural(children.length, 'item')}: ${listed(children.map(child => child.name))}.`);
    else if (word) parts.push(`It opens in ${/^[aeiou]/i.test(word) ? 'an' : 'a'} ${word.toLowerCase()}.`);
    if (tracked.lastAuthor)
      parts.push(
        tracked.lastDays
          ? `${tracked.lastAuthor} changed it last, ${plural(tracked.lastDays, 'day')} ago.`
          : `${tracked.lastAuthor} changed it last, today.`,
      );
    if (tracked.state !== ChangeState.UNSPECIFIED)
      parts.push(
        tracked.state === ChangeState.ADDED
          ? 'It is new and not committed yet.'
          : 'It has changes that are not committed.',
      );
    parts.push(
      on.length
        ? `Validation finds ${plural(on.length, 'problem')} on it: ${on.map(problem => problem.message).join('; ')}.`
        : 'Validation finds nothing wrong with it.',
    );
    return {
      text: parts.join(' '),
      itemIds: [about.id, ...children.slice(0, NAMED - 1).map(child => child.id)],
      steps,
    };
  }

  steps.push('Read what validation found', `Read the changes on ${git.branch}`);
  const levels = childrenOf(state, root);
  const changed = git.changes.filter(change => state.items.has(change.itemId)).length;
  return {
    text: `${root.name} holds ${plural(items.length, 'item')}${levels.length ? ` under ${listed(levels.map(level => level.name))}` : ''}. Validation finds ${found}, and ${plural(changed, 'item has', 'items have')} changes that are not committed on ${git.branch}.\n\nAsk me what is wrong, what changed, who changed what lately, or where something is. Select an item and I tell you about that one.`,
    itemIds: [],
    steps,
  };
}

/* the agent's answer to a question, said in its conversation when it is still there */
function answer(world: World, projectId: string, conversationId: string, asked: string, aboutId: string): void {
  const state = world.project(projectId);
  const conversation = agentOf(state).conversations.find(conversation => conversation.about!.id === conversationId);
  if (!conversation) return;
  const said = compose(world, state, asked, aboutId);
  say(conversation, Author.AGENT, said.text, said.itemIds, said.steps);
  conversation.about!.answering = false;
  tellAgent(world, state, AGENT, conversation);
}

export function serveAgent(world: World): void {
  const { server } = world;

  server.on(Agent.method.read, ref => {
    const agent = agentOf(world.project(ref.projectId));
    return { revision: agent.revision, conversations: agent.conversations.map(conversation => conversation.about!) };
  });
  server.on(Agent.method.readConversation, request =>
    conversation(world.project(request.projectId), request.conversationId),
  );

  server.on(Agent.method.ask, (request, call) => {
    const state = world.project(request.projectId);
    const agent = agentOf(state);
    const text = request.text.trim();
    if (!text) throw new Refused('empty', 'There is nothing to ask yet.');
    const found = request.conversationId
      ? conversation(state, request.conversationId)
      : create(ConversationSchema, {
          about: create(ConversationSummarySchema, { id: newShortGuid(), title: cut(text, TITLE) }),
        });
    if (found.about!.answering) throw new Refused('busy', 'The agent is still answering. Ask again when it is done.');
    /* the conversation that was spoken in last is the first of the list */
    agent.conversations = [found, ...agent.conversations.filter(conversation => conversation !== found)];
    const aboutId = state.items.has(request.aboutItemId) ? request.aboutItemId : '';
    say(found, Author.USER, text, aboutId ? [aboutId] : []);
    found.about!.answering = true;
    tellAgent(world, state, call, found);
    const id = found.about!.id;
    setTimeout(() => server.later(() => answer(world, request.projectId, id, text, aboutId)), world.seed.answerMs);
    return { conversationId: id };
  });

  server.on(Agent.method.rename, (request, call) => {
    const state = world.project(request.projectId);
    const found = conversation(state, request.conversationId);
    const title = request.title.trim();
    if (!title) throw new Refused('empty', 'A conversation needs a title.');
    found.about!.title = cut(title, TITLE);
    tellAgent(world, state, call, found);
    return {};
  });

  server.on(Agent.method.delete, (request, call) => {
    const state = world.project(request.projectId);
    const found = conversation(state, request.conversationId);
    const agent = agentOf(state);
    agent.conversations = agent.conversations.filter(conversation => conversation !== found);
    tellAgent(world, state, call, undefined, found.about!.id);
    return { message: `Deleted the conversation "${found.about!.title}"` };
  });
}
