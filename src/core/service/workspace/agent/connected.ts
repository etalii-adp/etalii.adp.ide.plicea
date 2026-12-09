/* The agent a person set in Settings › Agent (etalii.adp spec 115, T002): who answers a question is worked out from the
   agent settings of spec 114 that hold for the person who asks and the project asked in, read when the question is
   asked (FR-002). A model through its API answers through model.ts, a coding agent through ACP through acp.ts. Where no
   connection is set, the example agent answers where the workspace has one, and otherwise the question is refused as
   "not connected", in words that say where an agent is set (FR-003). A setting a connection needs and lacks is named
   before the question is kept. The showcase in a browser reaches no model and starts no program (FR-006). Beyond
   FR-017, as an experiment, both are offered the functions of Plicea (tools.ts): those the tools declare, such as the
   causal loop diagram's. */
import { Refused } from '../../../storage/backend';
import {
  AGENT_API,
  AGENT_ARGUMENTS,
  AGENT_COMMAND,
  AGENT_CONNECTION,
  AGENT_ENDPOINT,
  AGENT_KEY,
  AGENT_MODEL,
} from '../../../storage/rules';
import type { AgentHeld } from '../stores/secrets';
import { agentSettingsOf } from '../stores/layers';
import { accountOf, type Workspace } from '../stores/shared';
import type { Opened } from '../stores/opened';
import type { Call } from '../../common/core';
import { AcpSessions } from './acp';
import type { Answerer, Answering } from './conversations';
import { askModel, type ModelApi } from './model';
import { agentTools } from './tools';

export const NOT_CONNECTED = 'not-connected';
const WHERE = 'Settings › Agent';
/* the settings each connection needs, with their names as the Settings dialog says them */
const NEEDED: Record<string, string> = {
  [AGENT_API]: 'the API',
  [AGENT_ENDPOINT]: 'the address of the API',
  [AGENT_MODEL]: 'the model',
  [AGENT_KEY]: 'an API key',
  [AGENT_COMMAND]: 'the command of the coding agent',
};

/* what the model is told of where it is: Plicea, the project and the person, and what its functions let it do */
const systemOf = (project: string, person: string, tools: string): string =>
  `You are the agent of Plicea, where a solution's knowledge is gathered into one hierarchy that people and agents work in. You are talking with ${person || 'a person'} about the project "${project}". Answer in Markdown.\n\n${tools}`;

/** The agent a person set, before the agent the workspace was given (the showcase's example agent), where there is one. */
export function connectedAgent(workspace: Workspace, given?: Answerer): Answerer {
  /* the programs of the coding agents, started only where the program can start one */
  let acp: AcpSessions | undefined;
  const sessions = (): AcpSessions => (acp ??= new AcpSessions());
  const notConnected = (): never => {
    throw new Refused(NOT_CONNECTED, `No agent is connected. Choose one in ${WHERE}.`);
  };

  return {
    seed: given?.seed ? project => given.seed!(project) : undefined,
    /* only the showcase's example agent answers a question again: an agent a person set may change things */
    resumes: !!workspace.inBrowser && given?.resumes === true,
    forget: conversationId => {
      acp?.forget(conversationId);
      given?.forget?.(conversationId);
    },
    prepare: async (project: Opened, call: Call): Promise<Answering> => {
      /* the showcase keeps its example agent: a browser reaches no model of a person's and starts no program */
      if (workspace.inBrowser) return given ? given.prepare(project, call) : notConnected();
      const account = accountOf(workspace, call);
      const held = await agentSettingsOf(workspace, account, project);
      const value = (key: string): string => valueOf(held[key]);
      const connection = value(AGENT_CONNECTION);
      if (!connection) return given ? given.prepare(project, call) : notConnected();
      const lacks = (keys: string[]): void => {
        const missing = keys.filter(key => !value(key)).map(key => NEEDED[key]!);
        if (missing.length) throw new Refused('not-set', `Set ${listed(missing)} in ${WHERE} to talk with the agent.`);
      };
      if (connection === 'api') {
        const api = value(AGENT_API) as ModelApi;
        lacks([AGENT_API, AGENT_ENDPOINT, AGENT_MODEL, ...(api === 'openai-compatible' ? [] : [AGENT_KEY])]);
        const settings = { api, endpoint: value(AGENT_ENDPOINT), model: value(AGENT_MODEL), key: value(AGENT_KEY) };
        return async (conversation, _asked, aboutId, partial) => {
          const tools = await agentTools(workspace, project, call, aboutId);
          const system = systemOf(project.disk.root.found.name, account.name, tools.context);
          return askModel(settings, system, conversation, partial, undefined, tools);
        };
      }
      lacks([AGENT_COMMAND]);
      const settings = { command: value(AGENT_COMMAND), arguments: value(AGENT_ARGUMENTS) };
      const folder = project.disk.folder;
      return async (conversation, asked, aboutId, partial) => {
        const tools = await agentTools(workspace, project, call, aboutId);
        const context = `${systemOf(project.disk.root.found.name, account.name, tools.context)}\n\nThe functions are those of the MCP server "plicea".`;
        return sessions().ask(conversation.about!.id, settings, folder, asked, partial, { ...tools, context });
      };
    },
  };
}

const valueOf = (held: AgentHeld | undefined): string => (held && 'value' in held ? held.value : '');
const listed = (names: string[]): string =>
  names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : (names[0] ?? '');
