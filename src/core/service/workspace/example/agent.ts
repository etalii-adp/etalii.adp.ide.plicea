/* The example agent (etalii.adp spec 109, T027, research R9): a part the program's service is given where it runs on
   the examples. It answers the calls of the Agent store: the conversations a person has with the agent about a
   project. It reads the project as the stores have it, the hierarchy, what is wrong in its files, what git says and
   what the environment says, and answers from that in words; it changes nothing. Its answer comes a moment after the
   question, as a change. The conversations that are over when the examples are opened are the example's
   (examples/source/agent.yaml); keeping them, and what is said after, is agent/conversations.ts's. An agent a person
   sets in Settings › Agent answers before it, where the program can reach one (agent/connected.ts). */
import { create, type MessageInitShape } from '@bufbuild/protobuf';
import {
  AgentMessageSchema,
  Author,
  ConversationSchema,
  ConversationSummarySchema,
  type Conversation,
} from '../../../storage/gen/adp/storage/v1/agent_pb';
import { ChangeState } from '../../../storage/gen/adp/storage/v1/git_pb';
import type { ItemSchema } from '../../../storage/gen/adp/storage/v1/solution_pb';
import { RunState, Severity } from '../../../storage/gen/adp/storage/v1/status_pb';
import { shortGuidOf } from '../../../storage/ids';
import * as rules from '../../../storage/rules';
import { plural, whenOf } from '../../../storage/text';
import { git } from '../../../git/port';
import { cut, LAST, type Answer, type Answerer } from '../agent/conversations';
import type { Opened } from '../stores/opened';
import type { AgentPart, Workspace } from '../stores/shared';
import { elementAt, statusOf } from '../stores/status';
import { nth, present } from '../../../platform/present';
import { Content } from '../../../storage/gen/adp/storage/v1/content_pb';
import type { Call } from '../../calls/core';
import { ignored } from '../../../log';
import { understood } from './understanding';

export interface AgentWords {
  /* how long the agent takes to answer */
  answerMs: number;
  /* the conversations that are over, newest first; a message names the items it is about */
  conversations: Array<{
    title: string;
    day: string;
    time: string;
    messages: Array<{ author: string; time: string; text: string; items?: string[]; steps?: string[] }>;
  }>;
}

type Item = MessageInitShape<typeof ItemSchema>;
/* how many things an answer names before it says how many more there are */
const NAMED = 6;
const has = (text: string, ...words: string[]): boolean => words.some(word => text.includes(word));
/* a list in a sentence: "a, b and c", and how many more there are past the first few */
function listed(names: string[]): string {
  const shown = names.slice(0, NAMED);
  const more = names.length - shown.length;
  if (more) {
    return `${shown.join(', ')} and ${more} more`;
  }
  return shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}` : (shown[0] ?? '');
}
const SEVERITY_WORD: Record<number, string> = {
  [Severity.ERROR]: 'Error',
  [Severity.WARNING]: 'Warning',
  [Severity.INFO]: 'Note',
};
/* the words of a question that say nothing about what is looked for */
const SMALL = new Set(
  'the and for are was where find search which what that this with does have has all any item items called named show list can you there project solution about from use uses used'.split(
    ' ',
  ),
);

/* The agent of the examples, which answers from the items of the project as an agent would. */
export function exampleAgent(words: AgentWords): AgentPart {
  return (workspace: Workspace): Answerer => {
    const itemsOf = async (project: Opened): Promise<Item[]> => {
      await project.disk.levelsRead();
      return project.disk.items(project.disk.all());
    };

    /* the example's conversations, where the project's items are the ones they name */
    const seed = async (project: Opened): Promise<Conversation[]> => {
      const byName = new Map<string, string>();
      for (const item of await itemsOf(project)) {
        if (item.name && item.id && !byName.has(item.name)) {
          byName.set(item.name, item.id);
        }
      }
      const named = (names: string[] = []): string[] => names.map(name => byName.get(name) ?? '').filter(Boolean);
      return (
        words.conversations
          /* a project that lacks something a conversation is about never had it */
          .filter(conversation => {
            const names = conversation.messages.flatMap(message => message.items ?? []);
            return names.length > 0 && named(names).length === names.length;
          })
          .map((conversation, index) => {
            const messages = conversation.messages.map((message, at) =>
              create(AgentMessageSchema, {
                id: shortGuidOf(`agent/${index}/${at}`),
                author: message.author === 'user' ? Author.USER : Author.AGENT,
                text: message.text,
                time: message.time,
                itemIds: named(message.items),
                steps: message.steps ?? [],
              }),
            );
            return create(ConversationSchema, {
              about: create(ConversationSummarySchema, {
                id: shortGuidOf(`agent/${index}`),
                title: conversation.title,
                day: conversation.day,
                time: conversation.time,
                messages: messages.length,
                last: cut(present(conversation.messages.at(-1), 'conversation.messages.at(-1)').text, LAST),
              }),
              messages,
            });
          })
      );
    };

    /* what the agent says to a question, from the project as it is */
    const compose = async (project: Opened, asked: string, aboutId: string, call: Call): Promise<Answer> => {
      const { disk } = project;
      const question = asked.toLowerCase();
      const all = await itemsOf(project);
      const byId = new Map(all.map(item => [item.id ?? '', item]));
      const kindOf = (item: Item) => workspace.catalogue.kinds.find(kind => kind.name === item.kind);
      const root = present(byId.get(disk.root.id), 'byId.get(disk.root.id)');
      const about = byId.get(aboutId);
      const items = all.filter(item => item.parentId && !kindOf(item)?.storedInside);
      const name = (id: string): string => byId.get(id)?.name ?? '';
      const label = (item: Item): string => rules.inSentence(kindOf(item)?.label ?? 'item');
      const parentOf = (item: Item): Item | undefined => byId.get(item.parentId ?? '');
      const childrenOf = (item: Item): Item[] => all.filter(child => child.parentId === item.id);
      const subtree = (item: Item): Item[] => [item, ...childrenOf(item).flatMap(subtree)];
      const states = await Promise.all([project.git, ...project.roots.values()].map(root => root.state()));
      const state = { ...states[0], changed: states.flatMap(one => one.changed) };
      const problems = (await statusOf(workspace, project)).problems
        .filter(problem => byId.has(problem.itemId ?? ''))
        .sort((a, b) => (a.severity ?? 0) - (b.severity ?? 0));
      const count = (severity: Severity): number => problems.filter(problem => problem.severity === severity).length;
      const steps = [`Read the hierarchy of ${root.name}: ${plural(items.length, 'item')}`];
      const found = `${plural(count(Severity.ERROR), 'error')}, ${plural(count(Severity.WARNING), 'warning')} and ${plural(count(Severity.INFO), 'note')}`;
      /* the items that have files git says are changed, each with those files */
      const changes = new Map<string, Array<{ path: string; state: ChangeState }>>();
      for (const change of state.changed) {
        const id = elementAt(disk, change.path);
        if (!byId.has(id)) {
          continue;
        }
        changes.set(id, [...(changes.get(id) ?? []), change]);
      }

      const understanding = understood(question, {
        project: root.name ?? '',
        about:
          about && about !== root
            ? { name: about.name ?? '', ids: new Set(subtree(about).map(item => item.id ?? '')) }
            : undefined,
        /* a project without the tool that links items has none that are linked */
        holders: () =>
          workspace.server
            /* a call of its own: one with the id of the question is answered as the question was */
            .run(Content.method.readLinkables, { projectId: disk.id }, { ...call, id: `${call.id}.shared` })
            .then(
              read => read.documents,
              (error: unknown) => {
                ignored('example/agent')(error);
                return [];
              },
            ),
        kinds: new Set(workspace.catalogue.kinds.map(kind => kind.label)),
        named: listed,
      });
      if (understanding) {
        return understanding;
      }
      const overview = (): Answer => {
        steps.push('Read what validation found', `Read the changes on ${state.branch}`);
        const levels = childrenOf(root);
        return {
          text: `${root.name} holds ${plural(items.length, 'item')}${levels.length ? ` under ${listed(levels.map(level => level.name ?? ''))}` : ''}. Validation finds ${found}, and ${plural(changes.size, 'item has', 'items have')} changes that are not committed on ${state.branch}.\n\nAsk me how its parts connect, what is not known yet, what is wrong, what changed, or where something is. Select an item and I tell you about that one, or what a change to it affects.`,
          itemIds: [],
          steps,
        };
      };
      if (has(question, 'project about')) {
        return overview();
      }

      if (has(question, 'problem', 'error', 'warning', 'wrong', 'broken', 'validat', 'fix', 'issue')) {
        steps.push('Read what validation found');
        const under = about && about !== root ? new Set(subtree(about).map(item => item.id)) : null;
        const here = under ? problems.filter(problem => under.has(problem.itemId)) : [];
        const shown = here.length ? here : problems;
        const where = here.length ? `under ${present(about, 'about').name}` : `in ${root.name}`;
        if (!shown.length) {
          return { text: `Validation finds no problems in ${root.name}.`, itemIds: [], steps };
        }
        const lines = shown
          .slice(0, NAMED)
          .map(
            problem =>
              `• ${SEVERITY_WORD[problem.severity ?? 0] ?? 'Note'}, ${name(problem.itemId ?? '')}: ${problem.message}`,
          );
        const more = shown.length > NAMED ? `\nAnd ${shown.length - NAMED} more in the Problems tool window.` : '';
        const first = nth(shown, 0);
        const lead = here.length
          ? `Validation finds ${plural(here.length, 'problem')} ${where}:`
          : `Validation finds ${found} ${where}:`;
        return {
          text: `${lead}\n${lines.join('\n')}${more}\n\nI would start with ${name(first.itemId ?? '')}: ${first.severity === Severity.ERROR ? 'an error keeps it from being released' : 'it is the most serious one that is left'}.`,
          itemIds: [...new Set(shown.slice(0, NAMED).map(problem => problem.itemId ?? ''))],
          steps,
        };
      }

      /* who did what is a question for the log, also when it says "changed" */
      const lately = has(question, 'who ', 'lately', 'history', 'the log', 'recent');
      if (!lately && has(question, 'uncommitted', 'not committed', 'change', 'diff', 'pending', 'modified')) {
        steps.push(`Read the changes on ${state.branch}`);
        if (!changes.size) {
          return { text: `Nothing is waiting to be committed on ${state.branch}.`, itemIds: [], steps };
        }
        const added = [...changes.values()].filter(files =>
          files.some(file => file.state === ChangeState.ADDED),
        ).length;
        const files = [...changes.values()].reduce((sum, group) => sum + group.length, 0);
        const behind = state.behind
          ? ` The branch is ${plural(state.behind, 'commit')} behind ${state.upstream}, so pull before you push.`
          : '';
        return {
          text: `${plural(changes.size, 'item has', 'items have')} changes that are not committed on ${state.branch}, in ${plural(files, 'file')}: ${listed([...changes.keys()].map(name))}.${added ? ` ${plural(added, 'of them is', 'of them are')} new.` : ''}${behind}`,
          itemIds: [...changes.keys()].slice(0, NAMED),
          steps,
        };
      }

      if (lately || has(question, 'commit')) {
        steps.push(`Read the log of ${state.branch}`);
        const last = state.head ? await git().log(disk.where.repository, 5, 0, 'HEAD', '') : [];
        if (!last.length) {
          return { text: `There are no commits on ${state.branch} yet.`, itemIds: [], steps };
        }
        return {
          text: `The last ${plural(last.length, 'commit')} on ${state.branch}:\n${last.map(commit => `• ${commit.message.split('\n')[0]} (${commit.author}, ${whenOf(new Date(commit.at))})`).join('\n')}`,
          itemIds: [],
          steps,
        };
      }

      if (has(question, 'where', 'find', 'search', 'which')) {
        const asked = question.split(/[^\p{L}\p{N}]+/u).filter(word => word.length > 2 && !SMALL.has(word));
        steps.push('Searched the names of the items');
        /* a name that has more of the words comes first, then one that has them as whole words, then the shorter name */
        const score = (item: Item): number => {
          const lower = (item.name ?? '').toLowerCase();
          const whole = lower.split(/[^\p{L}\p{N}]+/u);
          return (
            asked.filter(word => lower.includes(word)).length * 100 +
            asked.filter(word => whole.includes(word)).length * 10 -
            lower.length / 100
          );
        };
        const hits = asked.length
          ? items
              .filter(item => asked.some(word => (item.name ?? '').toLowerCase().includes(word)))
              .sort((a, b) => score(b) - score(a))
          : [];
        if (!hits.length) {
          return {
            text: asked.length
              ? `Nothing in ${root.name} has ${listed(asked.map(word => `"${word}"`))} in its name.`
              : 'Tell me a word of its name and I look for it.',
            itemIds: [],
            steps,
          };
        }
        const lines = hits
          .slice(0, NAMED)
          .map(hit => `• ${hit.name}, ${label(hit)} in ${parentOf(hit)?.name ?? root.name}`);
        return {
          text: `${plural(hits.length, 'item has', 'items have')} that in ${hits.length === 1 ? 'its name' : 'their names'}:\n${lines.join('\n')}${hits.length > NAMED ? `\nAnd ${hits.length - NAMED} more.` : ''}`,
          itemIds: hits.slice(0, NAMED).map(hit => hit.id ?? ''),
          steps,
        };
      }

      if (has(question, 'run', 'deploy', 'release', 'environment', 'staging', 'production')) {
        steps.push('Read the environments and what was started');
        const status = await workspace.parts?.environment?.status(disk);
        const target = byId.get(status?.defaultRunId ?? '');
        const running = (status?.runs ?? []).filter(
          run => run.state === RunState.RUNNING || run.state === RunState.QUEUED,
        );
        const environments = status?.environments.length
          ? status.environments
              .map(environment => `${environment.name} is ${environment.healthy ? 'healthy' : 'not healthy'}`)
              .join(', ') + '.'
          : 'No environment reports its state yet.';
        const errors = count(Severity.ERROR)
          ? ` Validation still finds ${plural(count(Severity.ERROR), 'error')}, which I would clear before a release.`
          : '';
        return {
          text: `${environments}${target ? ` The run button starts ${target.name}.` : ''}${running.length ? ` Started and not done: ${listed(running.map(run => run.label ?? ''))}.` : ' Nothing is running now.'}${errors}`,
          itemIds: target?.id ? [target.id] : [],
          steps,
        };
      }

      if (has(question, 'add', 'create', 'new ', 'make', 'build', 'generate')) {
        const level = about?.container ? about : about ? (parentOf(about) ?? root) : root;
        const kind = kindOf(level);
        const takes = (
          level.accepts?.length ? level.accepts : kind?.takes.length ? kind.takes : workspace.catalogue.defaultAccepts
        )
          .map(taken => workspace.catalogue.kinds.find(one => one.name === taken)?.label)
          .filter((taken): taken is string => !!taken);
        steps.push(`Read what ${level.name} takes`);
        return {
          text: `${level.name} takes ${plural(takes.length, 'kind')} of item: ${takes.join(', ')}.\n\nNew, in the Explorer's menu on ${level.name}, adds one. It starts empty and opens in its tool, and it shows among the changes until it is committed.`,
          itemIds: [level.id ?? ''],
          steps,
        };
      }

      if (about && about !== root) {
        const kind = kindOf(about);
        const children = childrenOf(about);
        const on = problems.filter(problem => problem.itemId === about.id);
        const mine = changes.get(about.id ?? '') ?? [];
        const path: string[] = [];
        for (let ancestor = parentOf(about); ancestor; ancestor = parentOf(ancestor)) {
          path.unshift(ancestor.name ?? '');
        }
        steps.push(`Read ${about.name}`);
        const word = workspace.catalogue.words[kind?.tool ?? ''];
        const parts = [
          `${about.name} is ${/^[aeiou]/i.test(label(about)) ? 'an' : 'a'} ${label(about)} in ${path.join(' › ')}.`,
        ];
        if (about.link) {
          parts.push(
            `It comes from ${about.link.repository} at ${about.link.ref}, and what is in it is read-only here.`,
          );
        }
        if (children.length) {
          parts.push(
            `It holds ${plural(children.length, 'item')}: ${listed(children.map(child => child.name ?? ''))}.`,
          );
        } else if (word) {
          parts.push(`It opens in ${/^[aeiou]/i.test(word) ? 'an' : 'a'} ${word.toLowerCase()}.`);
        }
        if (mine.length) {
          parts.push(
            mine.every(file => file.state === ChangeState.ADDED)
              ? 'It is new and not committed yet.'
              : 'It has changes that are not committed.',
          );
        }
        parts.push(
          on.length
            ? `Validation finds ${plural(on.length, 'problem')} on it: ${on.map(problem => problem.message).join('; ')}.`
            : 'Validation finds nothing wrong with it.',
        );
        return {
          text: parts.join(' '),
          itemIds: [about.id ?? '', ...children.slice(0, NAMED - 1).map(child => child.id ?? '')],
          steps,
        };
      }

      return overview();
    };

    return {
      seed,
      /* it only reads the project, so a question its part stopped answering is answered again */
      resumes: true,
      /* the example agent answers every question, a moment after it was asked, from the project as it is then */
      prepare: (project, call) =>
        Promise.resolve(async (_conversation, asked, aboutId) => {
          await new Promise(done => setTimeout(done, words.answerMs));
          return compose(project, asked, aboutId, call).catch((error: unknown): Answer => ({
            text: `I could not read the project: ${error instanceof Error ? error.message : String(error)}`,
            itemIds: [],
            steps: [],
          }));
        }),
    };
  };
}
